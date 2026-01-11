const express = require('express');
const router = express.Router();
const { authenticateView, authorizeViewRole, flashMessages } = require('../middleware/viewAuth');

// Apply flash messages middleware
router.use(flashMessages);

// Protected - View user profile
router.get('/profile', authenticateView, async (req, res) => {
  try {
    const prisma = require('../prisma/client');
    const user = await prisma.user.findUnique({
      where: { id: req.session.userId },
      select: {
        id: true,
        email: true,
        name: true,
        role: true,
        createdAt: true,
      }
    });

    if (!user) {
      req.session.destroy();
      return res.redirect('/auth/login');
    }

    res.render('users/profile', {
      title: 'My Profile',
      user,
      activePage: 'profile'
    });
  } catch (error) {
    console.error('Profile page error:', error);
    res.render('error', {
      title: 'Error',
      message: 'Failed to load profile page.',
      activePage: 'profile'
    });
  }
});

// Protected - Update profile form
router.get('/profile/edit', authenticateView, (req, res) => {
  res.render('users/edit-profile', {
    title: 'Edit Profile',
    activePage: 'profile'
  });
});

module.exports = router;