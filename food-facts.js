'use strict';
function userAgent(){
 const contact=String(process.env.HN_BARCODE_CONTACT||'').trim();
 const safe=/^[A-Za-z0-9@.+_:/?=&%~-]{1,160}$/.test(contact)?' ('+contact+')':'';
 return 'PersonalHealthNutrition/1.5.13'+safe;
}
module.exports={userAgent};
