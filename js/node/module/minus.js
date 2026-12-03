export function formatDate(date){
    const year = date.getFullYear()
    const month = date.getMonth()+1
    const day = date.getDate()
    // return "year:"+year+"month:"+month+"day:"+day
    return `${year}-${month}-${day}`
}
export function minus(a,b){
    return a-b
}


// function minus(a,b){
//     return a-b
// }

// export default minus
