const jwt = require('jsonwebtoken');
const crypto = require('crypto');

// JWT secret must come from env in production. If unset in development,
// fall back to a derived per-install value so dev tokens don't survive
// process restarts but still work across requests within one run.
let JWT_SECRET = process.env.JWT_SECRET;
if (!JWT_SECRET) {
    if (process.env.NODE_ENV === 'production') {
        // Refuse to start in production without an explicit secret.
        // eslint-disable-next-line no-console
        console.error('FATAL: JWT_SECRET environment variable is required in production.');
        process.exit(1);
    }
    JWT_SECRET = crypto.randomBytes(32).toString('hex');
    // eslint-disable-next-line no-console
    console.warn('[auth] Using ephemeral JWT_SECRET (set JWT_SECRET env var for production).');
}

const authMiddleware = async (req, res, next) => {
    const token = req.cookies['auth_token'];

    if (!token) {
        if (req.path.startsWith('/api/') && !req.path.startsWith('/api/login') && !req.path.startsWith('/api/register')) {
            return res.status(401).json({ error: "Unauthorized" });
        }
        if (!req.path.startsWith('/login') && !req.path.startsWith('/register') && !req.path.startsWith('/public')) {
            return res.redirect('/login');
        }
        return next();
    }

    try {
        const decoded = jwt.verify(token, JWT_SECRET);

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
        res.clearCookie('auth_token');
        if (req.path.startsWith('/api/')) {
            return res.status(401).json({ error: "Invalid Token" });
        }
        return res.redirect('/login');
    }
};

module.exports = { authMiddleware, JWT_SECRET };
