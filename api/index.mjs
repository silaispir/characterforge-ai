import {createServer} from '../server/index.mjs';
import {processVercelImages} from '../server/sharp-processing.mjs';

const cloudOrigins=[process.env.VERCEL_URL,process.env.VERCEL_PROJECT_PRODUCTION_URL,process.env.VERCEL_BRANCH_URL].filter(Boolean).map(host=>'https://'+host);
const server=createServer({apiKey:'',cloudOrigins,cloudProcessor:processVercelImages,cloudReady:async()=>true,localStatusImpl:async()=>({configured:false,available:false,reason:'Ücretsiz yerel motor bilgisayarında çalışır; web sürümü kendi Gemini anahtarını kullanır.'})});
export default function handler(req,res){
  // Helpers are lazy: keep the raw request stream for the shared bounded reader.
  return new Promise(resolve=>{res.once('finish',resolve);res.once('close',resolve);server.emit('request',req,res);});
}
