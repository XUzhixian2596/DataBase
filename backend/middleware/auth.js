// JWT 认证中间件 — 令牌验证与角色鉴权

const jwt = require('jsonwebtoken');
const JWT_SECRET = 'exam_system_secret_key';

/**
 * 中间件：验证JWT令牌并设置用户信息到请求对象。
 */
function authMiddleware(req, res, next) {
    const authHeader = req.headers.authorization;
    let token = '';
    
    // 检查是否存在授权头，并提取令牌
    if (authHeader && authHeader.startsWith('Bearer ')) {
        token = authHeader.substring(7);
    }
    
    // 如果没有提供有效的令牌，返回401未登录错误
    if (!token) {
        return res.status(401).json({ error: '未登录' });
    }
    
    try {
        // 验证令牌并解码获取用户信息
        const decoded = jwt.verify(token, JWT_SECRET);
        req.user = decoded;
        
        // 继续处理请求
        next();
    } catch (err) {
        // 如果令牌无效，返回401 token无效错误
        return res.status(401).json({ error: 'token无效' });
    }
}

/**
 * 检查用户角色中间件。
 * @param {...number} roles - 用户需要具备的角色列表。
 */
function checkRole(...roles) {
    return (req, res, next) => {
        // 如果用户的角色不在提供的角色列表中，返回403权限不足错误
        if (!roles.includes(req.user.role)) {
            return res.status(403).json({ error: '权限不足' });
        }
        
        // 用户具有足够的权限，继续处理请求
        next();
    };
}

// 导出中间件函数
module.exports = { authMiddleware, checkRole };