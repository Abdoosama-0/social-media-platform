// Run the suite in a child without production credentials or dotenv discovery.
const {spawnSync}=require('node:child_process')
const {randomUUID}=require('node:crypto')

const env={NODE_ENV:'test',SECRET_TOKEN:randomUUID(),GOOGLE_CLIENT_ID:'test',GOOGLE_CLIENT_SECRET:'test',CALLBACK_URL:'http://localhost/callback'}
for(const k of ['PATH','SystemRoot','TEMP','TMP','HOME','NODE_V8_COVERAGE','SOC_MONGO_PORT','SOC_REDIS_PORT'])if(process.env[k])env[k]=process.env[k]
const result=spawnSync(process.execPath,['--test','suite.cjs'],{cwd:__dirname,env,stdio:'inherit'})
process.exitCode=result.status??1
