// Small tools for timing. Times are in milliseconds.
export const clamp=x=>Math.max(0,Math.min(1,x));
export const ease=x=>{x=clamp(x);return x*x*(3-2*x);};
// keys(t,[[ms,value],...]) eases from one value to the next. A value may be a list of numbers.
export const keys=(t,k)=>{if(t<=k[0][0])return k[0][1];for(let i=1;i<k.length;i++)if(t<k[i][0]){const [a,x]=k[i-1],[b,y]=k[i],e=ease((t-a)/(b-a));return Array.isArray(x)?x.map((v,j)=>v+(y[j]-v)*e):x+(y-x)*e;}return k.at(-1)[1];};
// 0, up to 1 from a, back to 0 from b
export const pulse=(t,a,b,e=140,f=e)=>ease((t-a)/e)*(1-ease((t-b)/f));
