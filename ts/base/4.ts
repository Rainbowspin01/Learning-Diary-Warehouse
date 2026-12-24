// 元组
let tuple: [number,string,boolean] = [1,'hello',true];
let arr: number[] = [1,2,3];
// arr = tuple;
let arr2:number[]= [4,...arr];
console.log(...arr2);