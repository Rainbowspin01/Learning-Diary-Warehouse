import mysql from 'mysql2/promise'; //创建数据库连接池

const pool = mysql.createPool({
    host: '127.0.0.1',
    user: 'root',
    password: 'yyqhaoshuai233',
    database: 'survey_db',
    port: 3306,
});

export default pool;