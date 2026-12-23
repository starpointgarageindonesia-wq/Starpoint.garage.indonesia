/* Starpoint Garage Web Push Service Worker — no offline caching of customer data. */
self.addEventListener("push",function(event){
  var payload={};
  try{payload=event.data?event.data.json():{};}catch(_){}
  var title=String(payload.title||"Starpoint Garage").slice(0,140);
  var body=String(payload.body||"Ada pembaruan pekerjaan.").slice(0,320);
  var url=String(payload.url||"/");
  if(!/^\/(?!\/)[a-zA-Z0-9/?#=&_.%-]*$/.test(url))url="/";
  event.waitUntil(self.registration.showNotification(title,{
    body:body,
    tag:"spg-"+Date.now()+"-"+Math.random().toString(36).slice(2),
    icon:"/favicon.svg",
    badge:"/favicon.svg",
    data:{url:url},
    requireInteraction:false
  }));
});
self.addEventListener("notificationclick",function(event){
  event.notification.close();
  var path=String(event.notification.data?.url||"/");
  if(!/^\/(?!\/)[a-zA-Z0-9/?#=&_.%-]*$/.test(path))path="/";
  var target=new URL(path,self.location.origin).href;
  event.waitUntil(self.clients.matchAll({type:"window",includeUncontrolled:true}).then(async function(windows){
    for(var client of windows){
      if(client.url&&new URL(client.url).origin===self.location.origin){
        if(typeof client.navigate==="function")await client.navigate(target).catch(function(){});
        return client.focus();
      }
    }
    return self.clients.openWindow(target);
  }));
});
