// 数据库连接池配置 — MySQL2 连接管理
const mysql = require('mysql2');

const db = mysql.createPool({
    host: 'localhost',
    user: 'root',
    password: 'XUzhixian233',
    database: 'exam_system',
    port: 3306,
    waitForConnections: true,
    connectionLimit: 10,
    queueLimit: 0,
    dateStrings: true
});

// 测试连接
db.getConnection((err, connection) => {
    if (err) {
        console.error('数据库连接失败:', err.message);
        process.exit(1);
    } else {
        console.log('数据库连接成功');
        connection.release();
    }
});

module.exports = db;
