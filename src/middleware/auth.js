const jwt = require('jsonwebtoken');
const config = require('../config');

// Hardcoded secret for now, ideally in env
const JWT_SECRET = process.env.JWT_SECRET || "super_secret_key_change_me_123";

const authMiddleware = async (req, res, next) => {
    // 1. Check Cookie
    const token = req.cookies['auth_token'];

    if (!token) {
        // If API request, return 401
        if (req.path.startsWith('/api/') && !req.path.startsWith('/api/login') && !req.path.startsWith('/api/register')) {
            return res.status(401).json({ error: "Unauthorized" });
        }
        // If Page request, redirect to login
        if (!req.path.startsWith('/login') && !req.path.startsWith('/register') && !req.path.startsWith('/public')) {
            return res.redirect('/login');
        }
        return next();
    }

    try {
        const decoded = jwt.verify(token, JWT_SECRET);
        
        // Fetch fresh user from DB to ensure role/status is up to date
        // process.nextTick or just await? Since this is async middleware we need to handle it.
        // Express middleware can be async.
        
        // We need 'User' model. It's not imported.
        // Let's assume we can import it.
        const User = require('../models/User'); 
        
        const user = await User.findById(decoded.userId).select('-password');
        
        if (!user) {
             res.clearCookie('auth_token');
             return res.redirect('/login');
        }

        req.user = { userId: user._id.toString(), username: user.username, role: user.role, maxBots: user.maxBots };
        res.locals.user = req.user;
        next();
    } catch (err) {
        // Invalid token
        res.clearCookie('auth_token');
         if (req.path.startsWith('/api/')) {
            return res.status(401).json({ error: "Invalid Token" });
        }
        return res.redirect('/login');
    }
};

module.exports = { authMiddleware, JWT_SECRET };
