const express = require('express');
const router = express.Router();
const prisma = require('../../prisma/client');
const { authenticateView, authorizeViewRole, flashMessages } = require('../../middleware/viewAuth');

// Apply flash messages middleware
router.use(flashMessages);

// All admin routes require admin role
router.use(authenticateView, authorizeViewRole('ADMIN'));

// Admin dashboard
router.get('/', async (req, res) => {
  try {
    const [
      totalUsers,
      totalVacancies,
      totalApplications,
      recentApplications,
      recentUsers
    ] = await Promise.all([
      prisma.user.count(),
      prisma.vacancy.count(),
      prisma.application.count(),
      prisma.application.findMany({
        take: 5,
        orderBy: { createdAt: 'desc' },
        include: {
          user: {
            select: { name: true, email: true }
          },
          vacancy: {
            select: { title: true, company: true }
          }
        }
      }),
      prisma.user.findMany({
        take: 5,
        orderBy: { createdAt: 'desc' },
        select: {
          id: true,
          name: true,
          email: true,
          role: true,
          createdAt: true
        }
      })
    ]);

    res.render('admin/dashboard', {
      title: 'Admin Dashboard',
      stats: {
        users: totalUsers,
        vacancies: totalVacancies,
        applications: totalApplications
      },
      recentApplications,
      recentUsers,
      activePage: 'admin'
    });
  } catch (error) {
    console.error('Admin dashboard error:', error);
    res.render('error', {
      title: 'Error',
      message: 'Failed to load admin dashboard.',
      activePage: 'admin'
    });
  }
});

// Users management
router.get('/users', async (req, res) => {
  try {
    const { page = 1, role, search } = req.query;
    const limit = 10;
    const skip = (parseInt(page) - 1) * limit;

    // Build filter
    const filter = {};
    
    if (role && ['ADMIN', 'MEMBER'].includes(role)) {
      filter.role = role;
    }
    
    if (search) {
      filter.OR = [
        { email: { contains: search, mode: 'insensitive' } },
        { name: { contains: search, mode: 'insensitive' } },
      ];
    }

    const users = await prisma.user.findMany({
      where: filter,
      skip,
      take: limit,
      select: {
        id: true,
        email: true,
        name: true,
        role: true,
        createdAt: true,
        _count: {
          select: { applications: true }
        }
      },
      orderBy: { createdAt: 'desc' },
    });

    const total = await prisma.user.count({ where: filter });

    res.render('admin/users', {
      title: 'Manage Users',
      users,
      search: search || '',
      role: role || '',
      pagination: {
        page: parseInt(page),
        limit,
        total,
        pages: Math.ceil(total / limit)
      },
      activePage: 'admin-users'
    });
  } catch (error) {
    console.error('Users management error:', error);
    res.render('error', {
      title: 'Error',
      message: 'Failed to load users management page.',
      activePage: 'admin-users'
    });
  }
});

// Add user form
router.get('/users/new', (req, res) => {
  res.render('admin/user-form', {
    title: 'Add New User',
    user: null,
    activePage: 'admin-users'
  });
});

// Edit user form
router.get('/users/:id/edit', async (req, res) => {
  try {
    const { id } = req.params;
    
    if (isNaN(id)) {
      req.session.flash = { 
        error: ['Invalid user ID'] 
      };
      return res.redirect('/admin/users');
    }

    const user = await prisma.user.findUnique({
      where: { id: parseInt(id) },
      select: {
        id: true,
        email: true,
        name: true,
        role: true,
      }
    });

    if (!user) {
      req.session.flash = { 
        error: ['User not found'] 
      };
      return res.redirect('/admin/users');
    }

    res.render('admin/user-form', {
      title: 'Edit User',
      user,
      activePage: 'admin-users'
    });
  } catch (error) {
    console.error('Edit user form error:', error);
    req.session.flash = { 
      error: ['Failed to load user edit form'] 
    };
    res.redirect('/admin/users');
  }
});

// Vacancies management
router.get('/vacancies', async (req, res) => {
  try {
    const { page = 1, active, search } = req.query;
    const limit = 10;
    const skip = (parseInt(page) - 1) * limit;

    // Build filter
    const filter = {};
    
    if (active === 'true') {
      filter.isActive = true;
    } else if (active === 'false') {
      filter.isActive = false;
    }
    
    if (search) {
      filter.OR = [
        { title: { contains: search, mode: 'insensitive' } },
        { company: { contains: search, mode: 'insensitive' } },
        { location: { contains: search, mode: 'insensitive' } },
      ];
    }

    const vacancies = await prisma.vacancy.findMany({
      where: filter,
      skip,
      take: limit,
      include: {
        _count: {
          select: { applications: true }
        }
      },
      orderBy: { createdAt: 'desc' },
    });

    const total = await prisma.vacancy.count({ where: filter });

    res.render('admin/vacancies', {
      title: 'Manage Vacancies',
      vacancies,
      search: search || '',
      active: active || '',
      pagination: {
        page: parseInt(page),
        limit,
        total,
        pages: Math.ceil(total / limit)
      },
      activePage: 'admin-vacancies'
    });
  } catch (error) {
    console.error('Vacancies management error:', error);
    res.render('error', {
      title: 'Error',
      message: 'Failed to load vacancies management page.',
      activePage: 'admin-vacancies'
    });
  }
});

// Add vacancy form
router.get('/vacancies/new', (req, res) => {
  res.render('admin/vacancy-form', {
    title: 'Add New Vacancy',
    vacancy: null,
    activePage: 'admin-vacancies'
  });
});

// Edit vacancy form
router.get('/vacancies/:id/edit', async (req, res) => {
  try {
    const { id } = req.params;
    
    if (isNaN(id)) {
      req.session.flash = { 
        error: ['Invalid vacancy ID'] 
      };
      return res.redirect('/admin/vacancies');
    }

    const vacancy = await prisma.vacancy.findUnique({
      where: { id: parseInt(id) },
    });

    if (!vacancy) {
      req.session.flash = { 
        error: ['Vacancy not found'] 
      };
      return res.redirect('/admin/vacancies');
    }

    res.render('admin/vacancy-form', {
      title: 'Edit Vacancy',
      vacancy,
      activePage: 'admin-vacancies'
    });
  } catch (error) {
    console.error('Edit vacancy form error:', error);
    req.session.flash = { 
      error: ['Failed to load vacancy edit form'] 
    };
    res.redirect('/admin/vacancies');
  }
});

// Applications management
router.get('/applications', async (req, res) => {
  try {
    const { page = 1, status, userId, vacancyId } = req.query;
    const limit = 10;
    const skip = (parseInt(page) - 1) * limit;

    // Build filter
    const filter = {};
    
    if (status && ['PENDING', 'REVIEWED', 'ACCEPTED', 'REJECTED'].includes(status)) {
      filter.status = status;
    }
    
    if (userId && !isNaN(userId)) {
      filter.userId = parseInt(userId);
    }
    
    if (vacancyId && !isNaN(vacancyId)) {
      filter.vacancyId = parseInt(vacancyId);
    }

    const applications = await prisma.application.findMany({
      where: filter,
      skip,
      take: limit,
      include: {
        user: {
          select: { 
            id: true, 
            name: true, 
            email: true 
          },
        },
        vacancy: {
          select: { 
            id: true, 
            title: true, 
            company: true 
          },
        },
      },
      orderBy: { createdAt: 'desc' },
    });

    const total = await prisma.application.count({ where: filter });

    // Get users and vacancies for filters
    const users = await prisma.user.findMany({
      select: { id: true, name: true, email: true },
      orderBy: { name: 'asc' }
    });

    const vacancies = await prisma.vacancy.findMany({
      select: { id: true, title: true, company: true },
      orderBy: { title: 'asc' }
    });

    res.render('admin/applications', {
      title: 'Manage Applications',
      applications,
      users,
      vacancies,
      filters: {
        status: status || '',
        userId: userId || '',
        vacancyId: vacancyId || ''
      },
      pagination: {
        page: parseInt(page),
        limit,
        total,
        pages: Math.ceil(total / limit)
      },
      activePage: 'admin-applications'
    });
  } catch (error) {
    console.error('Applications management error:', error);
    res.render('error', {
      title: 'Error',
      message: 'Failed to load applications management page.',
      activePage: 'admin-applications'
    });
  }
});

module.exports = router;