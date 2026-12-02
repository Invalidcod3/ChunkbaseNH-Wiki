// A stalled engine must be stopped before the caller returns its page work permit.
export function withWikiDeadline(operation,onTimeout,{timeoutMs=120000,setTimer=setTimeout,clearTimer=clearTimeout}={}){
  return new Promise((resolve,reject)=>{
    let settled=false;
    const finish=(fn,value)=>{if(settled)return;settled=true;clearTimer(timer);fn(value);};
    const timer=setTimer(()=>{
      if(settled)return;
      try{onTimeout();}finally{finish(reject,Error('地图任务长时间未完成，已停止计算以释放资源；请重新载入地图。'));}
    },timeoutMs);
    Promise.resolve().then(operation).then(value=>finish(resolve,value),error=>finish(reject,error));
  });
}
