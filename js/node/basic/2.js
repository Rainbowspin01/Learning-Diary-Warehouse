const playerAction = process.argv[process.argv.length-1]
let arr =['rock','paper','scissors']
let computerAction = arr[Math.floor(Math.random()*arr.length)]
console.log('你选择了'+'"'+playerAction+'"','电脑选择了'+'"'+computerAction+'"')

if(playerAction === computerAction){
    console.log('平局')
}else if(playerAction === 'rock' && computerAction === 'scissors'){
    console.log('你赢了')
}else if(playerAction === 'paper' && computerAction === 'rock'){
    console.log('你赢了')
}else if(playerAction === 'scissors' && computerAction === 'paper'){
    console.log('你赢了')
}else if(playerAction === 'rock' && computerAction === 'paper'){
    console.log('你输了')
}else if(playerAction === 'paper' && computerAction === 'rock'){
    console.log('你输了')
}else if(playerAction === 'scissors' && computerAction === 'paper'){
    console.log('你输了')
}else{
    console.log('请输入"rock"、"paper"、"scissors"中的一个')
}