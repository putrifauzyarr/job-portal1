const express = require('express');
const router = express.Router();
const MemberController = require('../../controllers/MemberController');
const { authenticateToken, authorizeRole } = require('../../middleware/auth');

// All routes require member authentication
router.use(authenticateToken, authorizeRole('MEMBER'));

// Profile management
router.get('/profile', MemberController.getMyProfile);
router.put('/profile', MemberController.updateMyProfile);

// Application management
router.get('/applications', MemberController.getMyApplications);
router.get('/applications/:id', MemberController.getApplicationById);
router.post('/applications', MemberController.applyToJob);
router.put('/applications/:id', MemberController.updateApplication);
router.delete('/applications/:id', MemberController.cancelApplication);

// Vacancy endpoints for members
router.get('/vacancies/applied', async (req, res) => {
  try {
    const userId = req.user.userId;
    
    const appliedVacancies = await req.prisma.vacancy.findMany({
      where: {
        applications: {
          some: {
            userId: userId
          }
        }
      },
      select: {
        id: true,
        title: true,
        company: true,
        location: true,
        salary: true,
        isActive: true,
        applications: {
          where: {
            userId: userId
          },
          select: {
            id: true,
            status: true,
            createdAt: true
          }
        }
      },
      orderBy: { createdAt: 'desc' }
    });

    res.json({
      success: true,
      data: appliedVacancies
    });
  } catch (error) {
    console.error('Get applied vacancies error:', error);
    res.status(500).json({ 
      success: false,
      error: 'Failed to fetch applied vacancies' 
    });
  }
});

module.exports = router;