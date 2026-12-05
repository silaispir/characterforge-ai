import {HttpError} from './domain.mjs';
import {createRequire} from 'node:module';
import {fileURLToPath} from 'node:url';
const require=createRequire(import.meta.url);

// Node 22.15 fetch ignores the environment's proxy. Use the configured route,
// preserving NO_PROXY and TLS verification. Never retry a provider request.
export function createProviderFetch({env=process.env,fetchImpl=(...args)=>globalThis.fetch(...args),createAgent=async options=>{
  const paths=[fileURLToPath(new URL('../',import.meta.url)),fileURLToPath(new URL('../.local/network-runtime/',import.meta.url))];
  const {EnvHttpProxyAgent}=require(require.resolve('undici',{paths}));return new EnvHttpProxyAgent(options);
}}={}){
  let agent;
  return async(url,options={})=>{
    const httpProxy=env.http_proxy||env.HTTP_PROXY,httpsProxy=env.https_proxy||env.HTTPS_PROXY,noProxy=env.no_proxy||env.NO_PROXY;
    if(!httpProxy&&!httpsProxy)return fetchImpl(url,options);
    agent??=Promise.resolve(createAgent({httpProxy,httpsProxy,noProxy}));
    return fetchImpl(url,{...options,dispatcher:await agent});
  };
}
export const providerFetch=createProviderFetch();
export function providerConnectionFailure(error){
  const timeout=error?.name==='TimeoutError';
  const reasons={EACCES:'access-denied',EPERM:'access-denied',ENOTFOUND:'dns',EAI_AGAIN:'dns',ECONNREFUSED:'refused',ECONNRESET:'reset',ETIMEDOUT:'timeout',UND_ERR_CONNECT_TIMEOUT:'timeout',CERT_HAS_EXPIRED:'certificate',UNABLE_TO_VERIFY_LEAF_SIGNATURE:'certificate',SELF_SIGNED_CERT_IN_CHAIN:'certificate'};
  const networkReason=timeout?'timeout':reasons[error?.cause?.code||error?.code]||'connection';
  return new HttpError(timeout?504:502,timeout?'Google isteği zaman aşımına uğradı. Yeniden denemeden önce kullanımını kontrol et.':networkReason==='access-denied'?'Bu bilgisayarın ağ ayarları Google bağlantısını engelliyor. Proxy ve güvenlik duvarı ayarlarını kontrol et.':networkReason==='certificate'?'Google bağlantısının sertifikası doğrulanamadı. Ağ sertifikasını kontrol et.':'Uygulama sunucusu Google’a bağlanamadı. Ağ veya proxy bağlantısını kontrol et.',{code:'provider-network',networkReason});
}
