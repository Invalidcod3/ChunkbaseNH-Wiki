export class WikiWorkBudget {
  constructor(send){this.send=send;this.pending=new Map();this.next=0;this.enabled=false;}
  acquire(signal){
    if(signal?.aborted)return Promise.reject(Error('CANCELLED'));
    if(!this.enabled)return Promise.resolve(()=>{});
    const id=++this.next;
    return new Promise((resolve,reject)=>{
      const release=()=>{signal?.removeEventListener('abort',abort);this.pending.delete(id);this.send('releaseWork',{id});};
      const abort=()=>{release();reject(Error('CANCELLED'));};
      this.pending.set(id,{resolve:()=>resolve(release),abort,release});
      signal?.addEventListener('abort',abort,{once:true});this.send('work',{id});
    });
  }
  receive(type,id){const item=this.pending.get(id);if(!item)return;
    if(type==='grant')item.resolve();else if(type==='deny')item.abort();
  }
  clear(){for(const item of [...this.pending.values()])item.abort();}
}
