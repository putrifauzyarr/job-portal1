const prisma = require('../prisma/client');

const authenticateView = async (req, res, next) => {
  if (!req.session.userId) {
    req.session.redirectTo = req.originalUrl;
    req.flash = req.flash || { error: [] };
    req.flash.error = ['Please login to access this page'];
    return res.redirect('/auth/login');
  }

  try {
    // Verify user still exists
    const user = await prisma.user.findUnique({
      where: { id: req.session.userId },
      select: { id: true, email: true, name: true, role: true }
    });

    if (!user) {
      req.session.destroy();
      req.flash = req.flash || { error: [] };
      req.flash.error = ['Your account no longer exists'];
      return res.redirect('/auth/login');
    }

    // Update session with latest user info
    req.session.userEmail = user.email;
    req.session.userName = user.name;
    req.session.userRole = user.role;
    
    // Make user info available to views
    res.locals.user = user;

    next();
  } catch (error) {
    console.error('View authentication error:', error);
    req.flash = req.flash || { error: [] };
    req.flash.error = ['Authentication error. Please login again'];
    res.redirect('/auth/login');
  }
};

const authorizeViewRole = (...allowedRoles) => {
  return (req, res, next) => {
    if (!req.session.userRole) {
      req.session.redirectTo = req.originalUrl;
      req.flash = req.flash || { error: [] };
      req.flash.error = ['Please login to access this page'];
      return res.redirect('/auth/login');
    }

    if (!allowedRoles.includes(req.session.userRole)) {
      return res.status(403).render('error', { 
        title: 'Access Denied',
        message: 'You do not have permission to access this page.',
        user: res.locals.user
      });
    }

    next();
  };
};

const isGuest = (req, res, next) => {
  if (req.session.userId) {
    return res.redirect('/');
  }
  next();
};

// Simple flash messages middleware
const flashMessages = (req, res, next) => {
  if (!req.session.flash) {
    req.session.flash = {};
  }
  
  res.locals.flash = req.session.flash;
  req.session.flash = {};
  
  next();
};

module.exports = { 
  authenticateView, 
  authorizeViewRole, 
  isGuest,
  flashMessages 
};