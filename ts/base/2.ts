//类型系统
//boolean\string\number\object\null\undefined\symbol\bigint

let a ="hello"; //string
let b = new String("hello");//String 包装对象类型
b = '123'
// a = b

let obj: Object;
obj = true;
obj = '';
obj = 1;
obj = {};
obj = [];
// obj = null;
// obj = undefined;

let obj2: {};
obj2 = {};
obj2 = [];
obj2 = '';


let obj3: object;
obj3 = {};
obj3 = [];
obj3 = function(){};
// obj3 = '123';

let s: 'hello';
s = 'hello';
// s = 'world';

let f: number|string|"hello";
f = 1;
f = 'hello';
f = 1.23;

let gender: 'male'|'female';
gender = 'male';
gender = 'female';

let h: string&number;
// h = 'hello';
// h = 1;

let j:{name:string}&{age:number};
j = {name:'hello',age:18};

type Age = number|string;
let age: Age = 18;
age = '18';

console.log(typeof age);

const k ={ x: 0 }
type T0 = typeof k;
console.log(typeof k);
