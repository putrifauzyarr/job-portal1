const bcrypt = require('bcryptjs');
const prisma = require('../prisma/client');

class AdminController {
  async getAllUsers(req, res) {
    try {
      const { 
        page = 1, 
        limit = 10, 
        role,
        search 
      } = req.query;
      
      const skip = (parseInt(page) - 1) * parseInt(limit);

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
        take: parseInt(limit),
        select: {
          id: true,
          email: true,
          name: true,
          role: true,
          createdAt: true,
          _count: {
            select: { applications: true },
          },
        },
        orderBy: { createdAt: 'desc' },
      });

      const total = await prisma.user.count({ where: filter });

      res.json({
        success: true,
        data: users,
        meta: {
          page: parseInt(page),
          limit: parseInt(limit),
          total,
          pages: Math.ceil(total / parseInt(limit)),
        },
      });
    } catch (error) {
      console.error('Get users error:', error);
      res.status(500).json({ 
        success: false,
        error: 'Failed to fetch users',
        message: 'An error occurred while fetching users' 
      });
    }
  }

  async getUserById(req, res) {
    try {
      const { id } = req.params;
      
      if (isNaN(id)) {
        return res.status(400).json({ 
          success: false,
          error: 'Invalid ID',
          message: 'User ID must be a number' 
        });
      }

      const user = await prisma.user.findUnique({
        where: { id: parseInt(id) },
        select: {
          id: true,
          email: true,
          name: true,
          role: true,
          createdAt: true,
          applications: {
            include: {
              vacancy: {
                select: {
                  id: true,
                  title: true,
                  company: true,
                },
              },
            },
            orderBy: { createdAt: 'desc' },
          },
        },
      });

      if (!user) {
        return res.status(404).json({ 
          success: false,
          error: 'Not found',
          message: 'User not found' 
        });
      }

      res.json({
        success: true,
        data: user
      });
    } catch (error) {
      console.error('Get user error:', error);
      res.status(500).json({ 
        success: false,
        error: 'Failed to fetch user',
        message: 'An error occurred while fetching user details' 
      });
    }
  }

  async createUser(req, res) {
    try {
      const { email, password, name, role = 'MEMBER' } = req.body;

      // Validation
      if (!email || !password || !name) {
        return res.status(400).json({ 
          success: false,
          error: 'Validation error',
          message: 'Email, password, and name are required' 
        });
      }

      if (password.length < 6) {
        return res.status(400).json({ 
          success: false,
          error: 'Validation error',
          message: 'Password must be at least 6 characters long' 
        });
      }

      if (!['ADMIN', 'MEMBER'].includes(role)) {
        return res.status(400).json({ 
          success: false,
          error: 'Validation error',
          message: 'Role must be either ADMIN or MEMBER' 
        });
      }

      // Check if user exists
      const existingUser = await prisma.user.findUnique({ where: { email } });
      if (existingUser) {
        return res.status(400).json({ 
          success: false,
          error: 'Creation failed',
          message: 'Email already registered' 
        });
      }

      // Hash password
      const hashedPassword = await bcrypt.hash(password, 10);

      const user = await prisma.user.create({
        data: {
          email,
          password: hashedPassword,
          name,
          role,
        },
      });

      res.status(201).json({ 
        success: true,
        message: 'User created successfully', 
        data: { 
          id: user.id, 
          email: user.email, 
          name: user.name, 
          role: user.role 
        }
      });
    } catch (error) {
      console.error('Create user error:', error);
      res.status(500).json({ 
        success: false,
        error: 'Failed to create user',
        message: 'An error occurred while creating user' 
      });
    }
  }

  async updateUser(req, res) {
    try {
      const { id } = req.params;
      const { email, name, role, password } = req.body;

      if (isNaN(id)) {
        return res.status(400).json({ 
          success: false,
          error: 'Invalid ID',
          message: 'User ID must be a number' 
        });
      }

      // Check if user exists
      const existingUser = await prisma.user.findUnique({
        where: { id: parseInt(id) }
      });

      if (!existingUser) {
        return res.status(404).json({ 
          success: false,
          error: 'Not found',
          message: 'User not found' 
        });
      }

      // Prevent self-demotion/deletion
      if (req.user.userId === parseInt(id) && role && role !== existingUser.role) {
        return res.status(400).json({ 
          success: false,
          error: 'Operation not allowed',
          message: 'You cannot change your own role' 
        });
      }

      // Check email uniqueness if changing email
      if (email && email !== existingUser.email) {
        const emailExists = await prisma.user.findUnique({ 
          where: { email } 
        });
        if (emailExists) {
          return res.status(400).json({ 
            success: false,
            error: 'Update failed',
            message: 'Email already in use' 
          });
        }
      }

      const updateData = {
        email: email || existingUser.email,
        name: name || existingUser.name,
        role: role || existingUser.role,
      };

      // Update password if provided
      if (password) {
        if (password.length < 6) {
          return res.status(400).json({ 
            success: false,
            error: 'Validation error',
            message: 'Password must be at least 6 characters long' 
          });
        }
        updateData.password = await bcrypt.hash(password, 10);
      }

      const user = await prisma.user.update({
        where: { id: parseInt(id) },
        data: updateData,
      });

      res.json({ 
        success: true,
        message: 'User updated successfully', 
        data: { 
          id: user.id, 
          email: user.email, 
          name: user.name, 
          role: user.role 
        }
      });
    } catch (error) {
      console.error('Update user error:', error);
      res.status(500).json({ 
        success: false,
        error: 'Failed to update user',
        message: 'An error occurred while updating user' 
      });
    }
  }

  async deleteUser(req, res) {
    try {
      const { id } = req.params;

      if (isNaN(id)) {
        return res.status(400).json({ 
          success: false,
          error: 'Invalid ID',
          message: 'User ID must be a number' 
        });
      }

      // Check if user exists
      const existingUser = await prisma.user.findUnique({
        where: { id: parseInt(id) }
      });

      if (!existingUser) {
        return res.status(404).json({ 
          success: false,
          error: 'Not found',
          message: 'User not found' 
        });
      }

      // Check if trying to delete self
      if (req.user.userId === parseInt(id)) {
        return res.status(400).json({ 
          success: false,
          error: 'Operation not allowed',
          message: 'You cannot delete your own account' 
        });
      }

      // Delete user's applications first
      await prisma.application.deleteMany({
        where: { userId: parseInt(id) }
      });

      // Delete user
      await prisma.user.delete({
        where: { id: parseInt(id) },
      });

      res.json({ 
        success: true,
        message: 'User deleted successfully' 
      });
    } catch (error) {
      console.error('Delete user error:', error);
      res.status(500).json({ 
        success: false,
        error: 'Failed to delete user',
        message: 'An error occurred while deleting user' 
      });
    }
  }

  async getAllApplications(req, res) {
    try {
      const { 
        page = 1, 
        limit = 10, 
        status,
        userId,
        vacancyId 
      } = req.query;
      
      const skip = (parseInt(page) - 1) * parseInt(limit);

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
        take: parseInt(limit),
        include: {
          user: {
            select: { 
              id: true, 
              name: true, 
              email: true,
              role: true 
            },
          },
          vacancy: {
            select: { 
              id: true, 
              title: true, 
              company: true,
              location: true 
            },
          },
        },
        orderBy: { createdAt: 'desc' },
      });

      const total = await prisma.application.count({ where: filter });

      res.json({
        success: true,
        data: applications,
        meta: {
          page: parseInt(page),
          limit: parseInt(limit),
          total,
          pages: Math.ceil(total / parseInt(limit)),
        },
      });
    } catch (error) {
      console.error('Get applications error:', error);
      res.status(500).json({ 
        success: false,
        error: 'Failed to fetch applications',
        message: 'An error occurred while fetching applications' 
      });
    }
  }

  async getApplicationById(req, res) {
    try {
      const { id } = req.params;
      
      if (isNaN(id)) {
        return res.status(400).json({ 
          success: false,
          error: 'Invalid ID',
          message: 'Application ID must be a number' 
        });
      }

      const application = await prisma.application.findUnique({
        where: { id: parseInt(id) },
        include: {
          user: {
            select: { 
              id: true, 
              name: true, 
              email: true,
              createdAt: true 
            },
          },
          vacancy: {
            select: { 
              id: true, 
              title: true, 
              company: true,
              location: true,
              salary: true,
              description: true 
            },
          },
        },
      });

      if (!application) {
        return res.status(404).json({ 
          success: false,
          error: 'Not found',
          message: 'Application not found' 
        });
      }

      res.json({
        success: true,
        data: application
      });
    } catch (error) {
      console.error('Get application error:', error);
      res.status(500).json({ 
        success: false,
        error: 'Failed to fetch application',
        message: 'An error occurred while fetching application details' 
      });
    }
  }

  async updateApplicationStatus(req, res) {
    try {
      const { id } = req.params;
      const { status } = req.body;

      if (isNaN(id)) {
        return res.status(400).json({ 
          success: false,
          error: 'Invalid ID',
          message: 'Application ID must be a number' 
        });
      }

      if (!['PENDING', 'REVIEWED', 'ACCEPTED', 'REJECTED'].includes(status)) {
        return res.status(400).json({ 
          success: false,
          error: 'Validation error',
          message: 'Invalid status. Must be PENDING, REVIEWED, ACCEPTED, or REJECTED' 
        });
      }

      // Check if application exists
      const existingApplication = await prisma.application.findUnique({
        where: { id: parseInt(id) }
      });

      if (!existingApplication) {
        return res.status(404).json({ 
          success: false,
          error: 'Not found',
          message: 'Application not found' 
        });
      }

      const application = await prisma.application.update({
        where: { id: parseInt(id) },
        data: { status },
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
              title: true, 
              company: true 
            },
          },
        },
      });

      res.json({ 
        success: true,
        message: 'Application status updated successfully', 
        data: application 
      });
    } catch (error) {
      console.error('Update application error:', error);
      res.status(500).json({ 
        success: false,
        error: 'Failed to update application',
        message: 'An error occurred while updating application' 
      });
    }
  }

  async getDashboardStats(req, res) {
    try {
      const [
        totalUsers,
        totalAdmins,
        totalMembers,
        totalVacancies,
        activeVacancies,
        totalApplications,
        pendingApplications,
        recentApplications
      ] = await Promise.all([
        prisma.user.count(),
        prisma.user.count({ where: { role: 'ADMIN' } }),
        prisma.user.count({ where: { role: 'MEMBER' } }),
        prisma.vacancy.count(),
        prisma.vacancy.count({ where: { isActive: true } }),
        prisma.application.count(),
        prisma.application.count({ where: { status: 'PENDING' } }),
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
        })
      ]);

      res.json({
        success: true,
        data: {
          users: {
            total: totalUsers,
            admins: totalAdmins,
            members: totalMembers,
          },
          vacancies: {
            total: totalVacancies,
            active: activeVacancies,
            inactive: totalVacancies - activeVacancies,
          },
          applications: {
            total: totalApplications,
            pending: pendingApplications,
            reviewed: totalApplications - pendingApplications,
          },
          recentApplications
        }
      });
    } catch (error) {
      console.error('Get dashboard stats error:', error);
      res.status(500).json({ 
        success: false,
        error: 'Failed to fetch dashboard statistics',
        message: 'An error occurred while fetching statistics' 
      });
    }
  }
}

module.exports = new AdminController();