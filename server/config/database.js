// Share one connection attempt per server instance and retry after failures.
const mongoose = require('mongoose')
let pending

module.exports = function connectDB() {
  if (mongoose.connection.readyState === 1) return Promise.resolve(mongoose)
  if (!pending) {
    pending = mongoose.connect(process.env.MONGODB_URI?.trim(), {
      serverSelectionTimeoutMS: 7000,
      connectTimeoutMS: 5000,
      maxPoolSize: 10,
      family: 4
    }).catch(error => {
      const servers = Array.from(error.reason?.servers?.values?.() || [])
      console.error('Mongo connection failed', error.name, error.code,
        servers.map(s => s.error?.cause?.code || s.error?.name))
      throw error
    }).finally(() => { pending = undefined })
  }
  return pending
}
