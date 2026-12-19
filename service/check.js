'use strict';
// Public listing only. Never read a token or submit an order.
const {LISTING,MODEL,AUTHORIZATION_CENTS}=require('./api');

async function checkListing(request=fetch) {
  const res=await request('https://overpay.com/api/v1/listings/'+LISTING,{
    method:'GET',redirect:'error',credentials:'omit',signal:AbortSignal.timeout(10000)
  });
  if (!res.ok) throw Error('Listing unavailable (HTTP '+res.status+')');
  const {data}=await res.json();
  const fields=data?.buyer_note_schema?.properties;
  if (data?.id!==LISTING || data.currency!=='USD' || data.price_cents!==AUTHORIZATION_CENTS ||
      !Array.isArray(fields?.model?.enum) || !fields.model.enum.includes(MODEL) ||
      fields.prompt?.type!=='string') throw Error('Review Overpay listing, price, model or prompt schema.');
  return {listing:LISTING,model:MODEL,authorization_cents:AUTHORIZATION_CENTS};
}

if (require.main===module) {
  checkListing().then(result=>console.log('Public listing verified. No order placed.',result))
    .catch(error=>{console.error(error.message);process.exitCode=1;});
}
module.exports={checkListing};
