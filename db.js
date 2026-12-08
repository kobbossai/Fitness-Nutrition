'use strict';
const {PGlite}=require('@electric-sql/pglite');
const {statements}=require('./schema');
let local;
function bind(segments,values){
 if(!Array.isArray(segments)||segments.length!==values.length+1) throw new TypeError('SQL must use tagged templates');
 return segments.reduce((q,s,i)=>q+(i?'$'+i:'')+s,'');
}
function localReady(){
 if(!local){
   const location=process.env.HN_LOCAL_DATABASE;
   if(!location)throw new Error('Local database path required');
   local=(async()=>{
      const db=new PGlite(location);
      await db.waitReady;
      try{
        await db.transaction(async t=>{
         const r=await t.query("SELECT to_regclass('public.nutrition_settings') IS NULL AS fresh");
         for(const statement of statements)await t.exec(statement);
         await t.exec("ALTER TABLE nutrition_settings ALTER COLUMN default_protein_target_g DROP DEFAULT; ALTER TABLE daily_targets ALTER COLUMN protein_g DROP DEFAULT;");
         if(r.rows[0].fresh)await t.exec("UPDATE nutrition_settings SET default_protein_target_g=NULL WHERE id=1");
        });
        return db;
      }catch(error){await db.close();throw error;}
   })();
 }
 return local;
}
function neon(url){
 if(process.env.HN_DATABASE_DRIVER==='neon'){
  if(!url)throw new Error('NEON_DATABASE_URL required for the Neon driver');
  return require('@neondatabase/serverless').neon(url);
 }
 return async (segments,...values)=>(await(await localReady()).query(bind(segments,values),values)).rows;
}
async function ready(){if(process.env.HN_DATABASE_DRIVER!=='neon')await localReady();}
async function close(){if(local){const db=await local;await db.close();local=undefined;}}
module.exports={neon,ready,close};
