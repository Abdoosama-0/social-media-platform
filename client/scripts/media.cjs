// Reproducible synthetic JPEG/PNG fixtures through the installed Next.js image optimizer.
// Byte totals represent one uncached download per image, excluding HTTP overhead.
const sharp=require('sharp')
const {optimizeImage}=require('next/dist/server/image-optimizer')
const assert=require('node:assert/strict')
const fs=require('node:fs')
async function main(){
  const rows=[]
  const files=process.argv.slice(2)
  for(let i=0;i<(files.length||6);i++){
    const width=1440+i*96,height=960
    const pixels=Buffer.alloc(width*height*3)
    let seed=19+i
    for(let y=0;y<height;y++)for(let x=0;x<width;x++){
      seed=(Math.imul(seed,1664525)+1013904223)>>>0
      const noise=(seed>>>24)*(i%3+1)/32
      const j=(y*width+x)*3
      pixels[j]=110+80*Math.sin((x+y)/(25+i*11))+noise
      pixels[j+1]=90+70*Math.cos(y/60)+noise
      pixels[j+2]=50+x/width*155+noise
    }
    const photo=sharp(pixels,{raw:{width,height,channels:3}})
    const buffer=files.length?fs.readFileSync(files[i]):await (i<4?photo.jpeg({quality:88}):photo.png()).toBuffer()
    const row={format:(await sharp(buffer).metadata()).format,original:buffer.length}
    for(const size of [750,1080]){
      const result=await optimizeImage({buffer,contentType:'image/webp',quality:75,width:size})
      const meta=await sharp(result).metadata()
      assert.equal(meta.width,size)
      assert.equal(meta.format,'webp')
      row[size]=result.length
    }
    rows.push(row)
  }
  const total=k=>rows.reduce((n,r)=>n+r[k],0)
  const report={rows,original:total('original'),webp750:total(750),webp1080:total(1080)}
  console.log(report)
  if(!files.length)fs.writeFileSync('media-results.json',JSON.stringify(report,null,2))
}
main().catch(e=>{console.error(e);process.exitCode=1})
