// interface 接口
interface Person{
    name:string;
    age:number;
    readonly gender:'male'|'female';
    girlfriend?:boolean;
}

const c:Person ={
    name:'zhangsan',
    age:18,
    gender:'male'
}

// c.gender = 'female';
c.girlfriend = true;

function formate(obj:Person){
    obj.age = obj.age +1    
}
formate(c);
console.log(c);