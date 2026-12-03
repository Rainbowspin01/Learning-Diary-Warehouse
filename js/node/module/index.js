//模块化
// const {add:add} = require('./add.js')

// console.log(add)
// import minus from './minus.js'
// console.log(minus(1,2))
import {formatDate,minus} from './minus.js'
console.log(formatDate(new Date()))
console.log(minus(1,2))
