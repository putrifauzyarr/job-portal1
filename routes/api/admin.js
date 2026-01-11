const express = require('express');
const router = express.Router();
const AdminController = require('../../controllers/AdminController');
const { authenticateToken, authorizeRole } = require('../../middleware/auth');

// All routes require admin authentication
router.use(authenticateToken, authorizeRole('ADMIN'));

// Dashboard statistics
router.get('/dashboard', AdminController.getDashboardStats);

// User management
router.get('/users', AdminController.getAllUsers);
router.get('/users/:id', AdminController.getUserById);
router.post('/users', AdminController.createUser);
router.put('/users/:id', AdminController.updateUser);
router.delete('/users/:id', AdminController.deleteUser);

// Application management
router.get('/applications', AdminController.getAllApplications);
router.get('/applications/:id', AdminController.getApplicationById);
router.put('/applications/:id/status', AdminController.updateApplicationStatus);

// Vacancy management (additional endpoints beyond /api/vacancies)
router.get('/vacancies/stats', async (req, res) => {
  try {
    const [
      totalVacancies,
      activeVacancies,
      vacanciesWithApplications
    ] = await Promise.all([
      req.prisma.vacancy.count(),
      req.prisma.vacancy.count({ where: { isActive: true } }),
      req.prisma.vacancy.count({
        where: {
          applications: {
            some: {}
          }
        }
      })
    ]);

    res.json({
      success: true,
      data: {
        total: totalVacancies,
        active: activeVacancies,
        inactive: totalVacancies - activeVacancies,
        withApplications: vacanciesWithApplications,
        withoutApplications: totalVacancies - vacanciesWithApplications
      }
    });
  } catch (error) {
    console.error('Get vacancy stats error:', error);
    res.status(500).json({ 
      success: false,
      error: 'Failed to fetch vacancy statistics' 
    });
  }
});

module.exports = router;