const prisma = require('../prisma/client');

class VacancyController {
  async getAllVacancies(req, res) {
    try {
      const { 
        search, 
        location, 
        page = 1, 
        limit = 10,
        activeOnly = true 
      } = req.query;
      
      const skip = (parseInt(page) - 1) * parseInt(limit);

      // Build filter
      const filter = {};
      
      if (activeOnly === 'true' || activeOnly === true) {
        filter.isActive = true;
      }
      
      if (search) {
        filter.OR = [
          { title: { contains: search, mode: 'insensitive' } },
          { company: { contains: search, mode: 'insensitive' } },
          { description: { contains: search, mode: 'insensitive' } },
          { requirements: { contains: search, mode: 'insensitive' } },
        ];
      }
      
      if (location) {
        filter.location = { contains: location, mode: 'insensitive' };
      }

      // Get vacancies
      const vacancies = await prisma.vacancy.findMany({
        where: filter,
        skip,
        take: parseInt(limit),
        orderBy: { createdAt: 'desc' },
        select: {
          id: true,
          title: true,
          company: true,
          location: true,
          salary: true,
          description: true,
          requirements: true,
          isActive: true,
          createdAt: true,
          _count: {
            select: { applications: true }
          }
        }
      });

      // Get total count for pagination
      const total = await prisma.vacancy.count({ where: filter });

      res.json({
        success: true,
        data: vacancies,
        meta: {
          page: parseInt(page),
          limit: parseInt(limit),
          total,
          pages: Math.ceil(total / parseInt(limit)),
        },
      });
    } catch (error) {
      console.error('Get vacancies error:', error);
      res.status(500).json({ 
        success: false,
        error: 'Failed to fetch vacancies',
        message: 'An error occurred while fetching vacancies' 
      });
    }
  }

  async getVacancyById(req, res) {
    try {
      const { id } = req.params;
      
      if (isNaN(id)) {
        return res.status(400).json({ 
          success: false,
          error: 'Invalid ID',
          message: 'Vacancy ID must be a number' 
        });
      }

      const vacancy = await prisma.vacancy.findUnique({
        where: { id: parseInt(id) },
        include: {
          _count: {
            select: { applications: true }
          }
        }
      });

      if (!vacancy) {
        return res.status(404).json({ 
          success: false,
          error: 'Not found',
          message: 'Vacancy not found' 
        });
      }

      // Check if user has already applied
      let hasApplied = false;
      if (req.user) {
        const existingApplication = await prisma.application.findFirst({
          where: { 
            userId: req.user.userId, 
            vacancyId: parseInt(id) 
          },
        });
        hasApplied = !!existingApplication;
      }

      res.json({
        success: true,
        data: vacancy,
        hasApplied
      });
    } catch (error) {
      console.error('Get vacancy error:', error);
      res.status(500).json({ 
        success: false,
        error: 'Failed to fetch vacancy',
        message: 'An error occurred while fetching vacancy details' 
      });
    }
  }

  async createVacancy(req, res) {
    try {
      const { 
        title, 
        company, 
        location, 
        salary, 
        description, 
        requirements 
      } = req.body;

      // Validation
      if (!title || !company || !location || !description || !requirements) {
        return res.status(400).json({ 
          success: false,
          error: 'Validation error',
          message: 'Title, company, location, description, and requirements are required' 
        });
      }

      const vacancy = await prisma.vacancy.create({
        data: {
          title,
          company,
          location,
          salary,
          description,
          requirements,
        },
      });

      res.status(201).json({ 
        success: true,
        message: 'Vacancy created successfully', 
        data: vacancy 
      });
    } catch (error) {
      console.error('Create vacancy error:', error);
      res.status(500).json({ 
        success: false,
        error: 'Failed to create vacancy',
        message: 'An error occurred while creating vacancy' 
      });
    }
  }

  async updateVacancy(req, res) {
    try {
      const { id } = req.params;
      const { 
        title, 
        company, 
        location, 
        salary, 
        description, 
        requirements, 
        isActive 
      } = req.body;

      if (isNaN(id)) {
        return res.status(400).json({ 
          success: false,
          error: 'Invalid ID',
          message: 'Vacancy ID must be a number' 
        });
      }

      // Check if vacancy exists
      const existingVacancy = await prisma.vacancy.findUnique({
        where: { id: parseInt(id) }
      });

      if (!existingVacancy) {
        return res.status(404).json({ 
          success: false,
          error: 'Not found',
          message: 'Vacancy not found' 
        });
      }

      const vacancy = await prisma.vacancy.update({
        where: { id: parseInt(id) },
        data: {
          title: title || existingVacancy.title,
          company: company || existingVacancy.company,
          location: location || existingVacancy.location,
          salary: salary !== undefined ? salary : existingVacancy.salary,
          description: description || existingVacancy.description,
          requirements: requirements || existingVacancy.requirements,
          isActive: isActive !== undefined ? isActive : existingVacancy.isActive,
        },
      });

      res.json({ 
        success: true,
        message: 'Vacancy updated successfully', 
        data: vacancy 
      });
    } catch (error) {
      console.error('Update vacancy error:', error);
      res.status(500).json({ 
        success: false,
        error: 'Failed to update vacancy',
        message: 'An error occurred while updating vacancy' 
      });
    }
  }

  async deleteVacancy(req, res) {
    try {
      const { id } = req.params;

      if (isNaN(id)) {
        return res.status(400).json({ 
          success: false,
          error: 'Invalid ID',
          message: 'Vacancy ID must be a number' 
        });
      }

      // Check if vacancy exists
      const existingVacancy = await prisma.vacancy.findUnique({
        where: { id: parseInt(id) }
      });

      if (!existingVacancy) {
        return res.status(404).json({ 
          success: false,
          error: 'Not found',
          message: 'Vacancy not found' 
        });
      }

      // Delete related applications first
      await prisma.application.deleteMany({
        where: { vacancyId: parseInt(id) }
      });

      // Delete vacancy
      await prisma.vacancy.delete({
        where: { id: parseInt(id) },
      });

      res.json({ 
        success: true,
        message: 'Vacancy deleted successfully' 
      });
    } catch (error) {
      console.error('Delete vacancy error:', error);
      res.status(500).json({ 
        success: false,
        error: 'Failed to delete vacancy',
        message: 'An error occurred while deleting vacancy' 
      });
    }
  }

  async getPublicVacancies(req, res) {
    try {
      const vacancies = await prisma.vacancy.findMany({
        where: { isActive: true },
        take: 20,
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

      res.json({
        success: true,
        data: vacancies
      });
    } catch (error) {
      console.error('Get public vacancies error:', error);
      res.status(500).json({ 
        success: false,
        error: 'Failed to fetch vacancies',
        message: 'An error occurred while fetching vacancies' 
      });
    }
  }
}

module.exports = new VacancyController();