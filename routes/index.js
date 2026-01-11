const express = require('express');
const router = express.Router();
const prisma = require('../prisma/client');
const { flashMessages } = require('../middleware/viewAuth');

// Apply flash messages middleware
router.use(flashMessages);

// Home page - public job listings
router.get('/', async (req, res) => {
  try {
    const vacancies = await prisma.vacancy.findMany({
      where: { isActive: true },
      take: 8,
      orderBy: { createdAt: 'desc' },
      select: {
        id: true,
        title: true,
        company: true,
        location: true,
        salary: true,
        createdAt: true,
      }
    });

    const stats = await Promise.all([
      prisma.vacancy.count({ where: { isActive: true } }),
      prisma.user.count({ where: { role: 'MEMBER' } }),
      prisma.application.count()
    ]);

    res.render('index', { 
      title: 'Job Portal - Find Your Dream Job',
      vacancies,
      stats: {
        totalJobs: stats[0],
        totalMembers: stats[1],
        totalApplications: stats[2]
      },
      activePage: 'home'
    });
  } catch (error) {
    console.error('Home page error:', error);
    res.render('error', { 
      title: 'Error',
      message: 'Failed to load home page. Please try again later.',
      activePage: 'home'
    });
  }
});

// About page
router.get('/about', (req, res) => {
  res.render('about', {
    title: 'About Us',
    activePage: 'about'
  });
});

// Contact page
router.get('/contact', (req, res) => {
  res.render('contact', {
    title: 'Contact Us',
    activePage: 'contact'
  });
});

// Terms page
router.get('/terms', (req, res) => {
  res.render('terms', {
    title: 'Terms of Service',
    activePage: 'terms'
  });
});

// Privacy page
router.get('/privacy', (req, res) => {
  res.render('privacy', {
    title: 'Privacy Policy',
    activePage: 'privacy'
  });
});

module.exports = router;