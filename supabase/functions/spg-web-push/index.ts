import { createClient } from "npm:@supabase/supabase-js@2.57.4";
import webpush from "npm:web-push@3.6.7";

const SUPABASE_URL=Deno.env.get("SUPABASE_URL")||"";
const SERVICE_KEY=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")||"";
const admin=createClient(SUPABASE_URL,SERVICE_KEY,{
  auth:{persistSession:false,autoRefreshToken:false}
});
const permittedOrigins=new Set([
  "https://starpointgarage.com",
  "https://www.starpointgarage.com",
  "https://owner.starpointgarage.com",
  "https://teknisi.starpointgarage.com"
]);
const encoder=new TextEncoder();
function sameSecret(a:string,b:string):boolean {
  const x=encoder.encode(a),y=encoder.encode(b);
  if(x.length!==y.length)return false;
  let difference=0;
  for(let i=0;i<x.length;i++)difference|=x[i]^y[i];
  return difference===0;
}
function respond(request:Request,payload:unknown,status=200):Response{
  const origin=request.headers.get("origin")||"";
  const headers:Record<string,string>={
    "Content-Type":"application/json;charset=utf-8",
    "Cache-Control":"no-store",
    "X-Content-Type-Options":"nosniff",
    "Vary":"Origin"
  };
  if(permittedOrigins.has(origin)) headers["Access-Control-Allow-Origin"]=origin;
  if(request.method==="OPTIONS"){
    headers["Access-Control-Allow-Methods"]="GET, POST, OPTIONS";
    headers["Access-Control-Allow-Headers"]="Content-Type, Authorization, apikey";
    headers["Access-Control-Max-Age"]="3600";
  }
  return new Response(request.method==="OPTIONS"?null:JSON.stringify(payload),{status,headers});
}
async function rpc(name:string,args:Record<string,unknown>={}):Promise<unknown>{
  const {data,error}=await admin.rpc(name,args);
  if(error)throw new Error("Push database RPC failed: "+name+" ("+error.code+")");
  return data;
}
type Secrets={public_key?:string|null;private_key?:string|null;dispatch_token:string};
async function config():Promise<Secrets>{
  const current=await rpc("spg_push_internal_config") as Secrets;
  if(current?.private_key&&current?.public_key)return current;
  const keys=webpush.generateVAPIDKeys();
  await rpc("spg_push_init_vapid",{p_public:keys.publicKey,p_private:keys.privateKey});
  const stored=await rpc("spg_push_internal_config") as Secrets;
  if(!stored?.private_key || !stored?.public_key || !stored.dispatch_token)
    throw new Error("Web Push configuration unavailable");
  return stored;
}
async function getAuthenticatedUser(req:Request):Promise<string>{
  const header=req.headers.get("authorization")||"";
  if(!/^Bearer\s+\S+$/i.test(header))throw new Error("AUTH_REQUIRED");
  const token=header.replace(/^Bearer\s+/i,"");
  if(token.length>6000)throw new Error("AUTH_REQUIRED");
  const {data,error}=await admin.auth.getUser(token);
  if(error||!data?.user?.id)throw new Error("AUTH_REQUIRED");
  return data.user.id;
}
function isPushEndpoint(endpoint:string):boolean{
  try{
    const url=new URL(endpoint);
    if(url.protocol!=="https:"||url.username||url.password||url.port)return false;
    const host=url.hostname.toLowerCase();
    return host==="fcm.googleapis.com"||host==="updates.push.services.mozilla.com"||
      host==="push.services.mozilla.com"||host==="web.push.apple.com"||
      /^[a-z0-9.-]+\.notify\.windows\.com$/.test(host);
  }catch{return false;}
}
Deno.serve(async(request:Request)=>{
  const origin=request.headers.get("origin");
  if(origin&&!permittedOrigins.has(origin))return respond(request,{error:"ORIGIN_NOT_ALLOWED"},403);
  if(request.method==="OPTIONS")return respond(request,{},204);
  const pathname=new URL(request.url).pathname;
  const route=pathname.split("/").filter(Boolean).at(-1)||"";
  if(request.method==="GET"&&route==="config"){
    try{
      const keys=await config();
      return respond(request,{vapidPublicKey:keys.public_key,enabled:true});
    }catch(e){console.error("Push config unavailable",String(e).slice(0,140));return respond(request,{error:"PUSH_CONFIG_UNAVAILABLE"},503);}
  }
  if(request.method==="POST"&&(route==="subscribe"||route==="unsubscribe")){
    let userId:string;
    try{userId=await getAuthenticatedUser(request);}
    catch{return respond(request,{error:"AUTH_REQUIRED"},401);}
    let payload:Record<string,unknown>;
    try{payload=await request.json();}catch{return respond(request,{error:"INVALID_JSON"},400);}
    try {
      if(route==="subscribe"){
        const role=String(payload.role||"");
        const subscription=payload.subscription as Record<string,unknown>||{};
        const endpoint=String(subscription.endpoint||"");
        const keys=subscription.keys as Record<string,unknown>||{};
        if(!isPushEndpoint(endpoint))return respond(request,{error:"INVALID_PUSH_ENDPOINT"},400);
        await rpc("spg_push_register_admin",{
          p_user_id:userId,p_role:role,p_endpoint:endpoint,
          p_p256dh:String(keys.p256dh||""),p_auth:String(keys.auth||"")
        });
        return respond(request,{ok:true,role});
      }
      const endpoint=String(payload.endpoint||"");
      if(!isPushEndpoint(endpoint))return respond(request,{error:"INVALID_PUSH_ENDPOINT"},400);
      await rpc("spg_push_unregister_admin",{p_user_id:userId,p_endpoint:endpoint});
      return respond(request,{ok:true});
    }catch(e){
      console.warn("Push subscription rejected (safe)",String(e).slice(0,135));
      return respond(request,{error:"SUBSCRIPTION_REJECTED"},403);
    }
  }
  if(request.method==="POST"&&route==="test"){
    let userId:string;
    try{userId=await getAuthenticatedUser(request);}
    catch{return respond(request,{error:"AUTH_REQUIRED"},401);}
    try{
      const payload=await request.json() as Record<string,unknown>;
      const role=String(payload.role||"");
      if(!["member","owner","technician"].includes(role))
        return respond(request,{error:"INVALID_ROLE"},400);
      const queued=await rpc("spg_push_enqueue_test_admin",{
        p_user_id:userId,p_role:role
      });
      return respond(request,{ok:true,queued:Number(queued||0),delivery:"scheduled"});
    }catch(e){
      console.warn("Push test declined",String(e).slice(0,120));
      return respond(request,{error:"TEST_UNAVAILABLE_OR_RATE_LIMITED"},429);
    }
  }
  if(request.method==="POST"&&route==="deliver"){
    try{
      const keys=await config();
      const provided=request.headers.get("x-spg-cron-secret")||"";
      if(!provided||!sameSecret(provided,keys.dispatch_token))
        return respond(request,{error:"FORBIDDEN"},403);
      webpush.setVapidDetails("https://starpointgarage.com",
        String(keys.public_key),String(keys.private_key));
      const batch=await rpc("spg_push_claim_batch",{p_limit:35}) as Array<Record<string,unknown>>||[];
      let success=0,failed=0,removed=0;
      for(const job of batch){
        let sent=false,gone=false,reason="";
        try{
          const endpoint=String(job.endpoint||"");
          if(!isPushEndpoint(endpoint))throw new Error("Invalid push endpoint in queue");
          await webpush.sendNotification({
            endpoint,keys:{
              p256dh:String(job.p256dh||""),
              auth:String(job.auth||"")
            }
          },JSON.stringify({
            title:String(job.title||"Starpoint Garage").slice(0,140),
            body:String(job.body||"Ada pembaruan.").slice(0,320),
            url:String(job.url||"/").slice(0,100)
          }),{TTL:300,urgency:"normal"});
          sent=true;success++;
        }catch(e){
          const error=e as {statusCode?:number;message?:string};
          gone=error?.statusCode===404||error?.statusCode===410;
          if(gone)removed++;
          failed++;
          reason=gone?"subscription_gone":"delivery_failed";
        }
        await rpc("spg_push_ack_admin",{
          p_id:Number(job.id),p_sent:sent,p_gone:gone,p_error:reason
        });
      }
      return respond(request,{ok:true,claimed:batch.length,sent:success,failed,expired_subscriptions:removed});
    }catch(e){
      console.error("Push delivery failed",String(e).slice(0,130));
      return respond(request,{error:"DELIVERY_UNAVAILABLE"},503);
    }
  }
  return respond(request,{error:"NOT_FOUND"},404);
});
