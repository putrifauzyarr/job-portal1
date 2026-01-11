const express = require('express');
const router = express.Router();
const prisma = require('../../prisma/client');
const { authenticateView, flashMessages } = require('../../middleware/viewAuth');

// Apply flash messages middleware
router.use(flashMessages);

// Public job listings
router.get('/', async (req, res) => {
  try {
    const { search, location, page = 1 } = req.query;
    const limit = 10;
    const skip = (parseInt(page) - 1) * limit;

    // Build filter
    const filter = { isActive: true };
    
    if (search) {
      filter.OR = [
        { title: { contains: search, mode: 'insensitive' } },
        { company: { contains: search, mode: 'insensitive' } },
        { description: { contains: search, mode: 'insensitive' } },
      ];
    }
    
    if (location) {
      filter.location = { contains: location, mode: 'insensitive' };
    }

    // Get vacancies
    const vacancies = await prisma.vacancy.findMany({
      where: filter,
      skip,
      take: limit,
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

    // Get total count for pagination
    const total = await prisma.vacancy.count({ where: filter });

    // Get unique locations for filter
    const locations = await prisma.vacancy.findMany({
      where: { isActive: true },
      select: { location: true },
      distinct: ['location']
    });

    res.render('jobs/list', {
      title: 'Job Listings',
      vacancies,
      search: search || '',
      location: location || '',
      locations: locations.map(l => l.location).filter(Boolean),
      pagination: {
        page: parseInt(page),
        limit,
        total,
        pages: Math.ceil(total / limit),
        hasNext: page * limit < total,
        hasPrev: page > 1
      },
      activePage: 'jobs'
    });
  } catch (error) {
    console.error('Job listings error:', error);
    res.render('error', {
      title: 'Error',
      message: 'Failed to load job listings.',
      activePage: 'jobs'
    });
  }
});

// Job details - requires authentication
router.get('/:id', authenticateView, async (req, res) => {
  try {
    const { id } = req.params;
    
    if (isNaN(id)) {
      return res.render('error', {
        title: 'Invalid Job ID',
        message: 'The job ID is invalid.',
        activePage: 'jobs'
      });
    }

    const vacancy = await prisma.vacancy.findUnique({
      where: { id: parseInt(id) },
    });

    if (!vacancy) {
      return res.render('error', {
        title: 'Job Not Found',
        message: 'The job you are looking for does not exist.',
        activePage: 'jobs'
      });
    }

    // Check if user has already applied
    let hasApplied = false;
    if (req.session.userId) {
      const existingApplication = await prisma.application.findFirst({
        where: { 
          userId: req.session.userId, 
          vacancyId: parseInt(id) 
        },
      });
      hasApplied = !!existingApplication;
    }

    res.render('jobs/detail', {
      title: `${vacancy.title} - ${vacancy.company}`,
      vacancy,
      hasApplied,
      activePage: 'jobs'
    });
  } catch (error) {
    console.error('Job details error:', error);
    res.render('error', {
      title: 'Error',
      message: 'Failed to load job details.',
      activePage: 'jobs'
    });
  }
});

// Apply to job
router.post('/:id/apply', authenticateView, async (req, res) => {
  try {
    const { id } = req.params;
    const { coverLetter } = req.body;
    
    if (isNaN(id)) {
      req.session.flash = { 
        error: ['Invalid job ID'] 
      };
      return res.redirect(`/jobs/${id}`);
    }

    // Check if vacancy exists and is active
    const vacancy = await prisma.vacancy.findUnique({
      where: { 
        id: parseInt(id),
        isActive: true 
      },
    });

    if (!vacancy) {
      req.session.flash = { 
        error: ['Job not found or is no longer available'] 
      };
      return res.redirect('/jobs');
    }

    // Check if already applied
    const existingApplication = await prisma.application.findFirst({
      where: { 
        userId: req.session.userId, 
        vacancyId: parseInt(id) 
      },
    });

    if (existingApplication) {
      req.session.flash = { 
        error: ['You have already applied to this job'] 
      };
      return res.redirect(`/jobs/${id}`);
    }

    // Create application
    await prisma.application.create({
      data: {
        userId: req.session.userId,
        vacancyId: parseInt(id),
        coverLetter: coverLetter || null,
      },
    });

    req.session.flash = { 
      success: ['Application submitted successfully!'] 
    };
    res.redirect(`/jobs/${id}`);
  } catch (error) {
    console.error('Apply job error:', error);
    req.session.flash = { 
      error: ['Failed to submit application. Please try again.'] 
    };
    res.redirect(`/jobs/${req.params.id}`);
  }
});

module.exports = router;