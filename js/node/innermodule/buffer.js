// const {Buffer} = require('node:buffer')
// const buf = Buffer.from('hello world')
// console.log(buf)
// console.log(buf.toString())

const {Blob} = require('node:buffer')
const blob = new Blob([Buffer.from('hello world')])
console.log(blob)
console.log(blob.toString())