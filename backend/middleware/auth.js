const jwt = require('jsonwebtoken');
const JWT_SECRET = 'exam_system_secret_key';

function authMiddleware(req, res, next) {
    const authHeader = req.headers.authorization;
    let token = '';
    
    if (authHeader && authHeader.startsWith('Bearer ')) {
        token = authHeader.substring(7);
    }
    
    if (!token) {
        return res.status(401).json({ error: '未登录' });
    }
    
    try {
        const decoded = jwt.verify(token, JWT_SECRET);
        req.user = decoded;
        next();
    } catch (err) {
        return res.status(401).json({ error: 'token无效' });
    }
}

function checkRole(...roles) {
    return (req, res, next) => {
        if (!roles.includes(req.user.role)) {
            return res.status(403).json({ error: '权限不足' });
        }
        next();
    };
}

module.exports = { authMiddleware, checkRole };