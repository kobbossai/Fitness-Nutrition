// Retired hosted-provider adapter: active meal vision is supplied by v150api through your configured endpoint.
const {json}=require('./helpers');
async function meal(req,res){return json(res,503,{ok:false,error:'VISION_NOT_CONFIGURED'});}
async function test(req,res){return json(res,404,{ok:false,error:'NOT_FOUND'});}
module.exports={meal,test};
