// QR Model 2, version 5-L (byte mode), mask 0.
export function qrMatrix(message:string){
 const bytes=Array.from(new TextEncoder().encode(message));if(bytes.length>106)throw Error('QR link is too long');
 const bits:number[]=[];const append=(v:number,n:number)=>{for(let i=n-1;i>=0;i--)bits.push((v>>i)&1)};
 append(4,4);append(bytes.length,8);bytes.forEach(b=>append(b,8));append(0,Math.min(4,864-bits.length));while(bits.length%8)bits.push(0);
 const data:number[]=[];for(let i=0;i<bits.length;i+=8)data.push(bits.slice(i,i+8).reduce((x,b)=>(x<<1)|b,0));let pad=0;while(data.length<108)data.push(pad++%2===0?0xec:0x11);
 // Reed-Solomon parity.
 const mul=(x:number,y:number)=>{let z=0;for(let i=7;i>=0;i--){z=(z<<1)^((z>>>7)*0x11d);z^=((y>>>i)&1)*x}return z};
 const gen=Array(26).fill(0);gen[25]=1;let root=1;for(let i=0;i<26;i++){for(let j=0;j<26;j++){gen[j]=mul(gen[j],root);if(j<25)gen[j]^=gen[j+1]}root=mul(root,2)}
 const parity=Array(26).fill(0);for(const b of data){const f=b^parity.shift();parity.push(0);for(let i=0;i<26;i++)parity[i]^=mul(gen[i],f)}
 const code=data.concat(parity);const n=37;const cells=Array.from({length:n},()=>Array(n).fill(false)),fn=Array.from({length:n},()=>Array(n).fill(false));
 const set=(x:number,y:number,b:boolean)=>{if(x>=0&&y>=0&&x<n&&y<n){cells[y][x]=b;fn[y][x]=true}};
 for(let i=0;i<n;i++){set(6,i,i%2===0);set(i,6,i%2===0)}
 for(const [cx,cy] of [[3,3],[n-4,3],[3,n-4]])for(let dy=-4;dy<=4;dy++)for(let dx=-4;dx<=4;dx++){const d=Math.max(Math.abs(dx),Math.abs(dy));set(cx+dx,cy+dy,d!==2&&d!==4)}
 for(let dy=-2;dy<=2;dy++)for(let dx=-2;dx<=2;dx++)set(30+dx,30+dy,Math.max(Math.abs(dx),Math.abs(dy))!==1)
 const fmt=0x77c4,bit=(i:number)=>((fmt>>>i)&1)!==0;
 for(let i=0;i<=5;i++)set(8,i,bit(i));set(8,7,bit(6));set(8,8,bit(7));set(7,8,bit(8));for(let i=9;i<15;i++)set(14-i,8,bit(i));
 for(let i=0;i<8;i++)set(n-1-i,8,bit(i));for(let i=8;i<15;i++)set(8,n-15+i,bit(i));set(8,n-8,true);
 let index=0;for(let right=n-1;right>=1;right-=2){if(right===6)right=5;for(let vert=0;vert<n;vert++){const y=((right+1)&2)===0?n-1-vert:vert;for(let j=0;j<2;j++){const x=right-j;if(!fn[y][x]){const b=index<code.length*8?((code[index>>>3]>>>(7-(index&7)))&1)!==0:false;cells[y][x]=b!==((x+y)%2===0);index++}}}}
 return cells;
}
