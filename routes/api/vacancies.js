const express = require('express');
const router = express.Router();
const VacancyController = require('../../controllers/VacancyController');
const { authenticateToken, authorizeRole } = require('../../middleware/auth');

// Public - Get all vacancies (list only - limited info)
router.get('/', (req, res, next) => {
  // Override to return limited info for public access
  req.query.activeOnly = true;
  VacancyController.getPublicVacancies(req, res);
});

// Protected - Get vacancy details (requires authentication)
router.get('/:id', authenticateToken, VacancyController.getVacancyById);

// Protected - Admin only routes for vacancy management
router.post('/', authenticateToken, authorizeRole('ADMIN'), VacancyController.createVacancy);
router.put('/:id', authenticateToken, authorizeRole('ADMIN'), VacancyController.updateVacancy);
router.delete('/:id', authenticateToken, authorizeRole('ADMIN'), VacancyController.deleteVacancy);

// Protected - Get all vacancies with full info (admin only)
router.get('/admin/all', authenticateToken, authorizeRole('ADMIN'), VacancyController.getAllVacancies);

module.exports = router;