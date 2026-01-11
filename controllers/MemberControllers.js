const prisma = require('../prisma/client');

class MemberController {
  async getMyApplications(req, res) {
    try {
      const userId = req.user.userId;
      const { status } = req.query;
      
      // Build filter
      const filter = { userId };
      
      if (status && ['PENDING', 'REVIEWED', 'ACCEPTED', 'REJECTED'].includes(status)) {
        filter.status = status;
      }
      
      const applications = await prisma.application.findMany({
        where: filter,
        include: {
          vacancy: {
            select: {
              id: true,
              title: true,
              company: true,
              location: true,
              salary: true,
              isActive: true,
            },
          },
        },
        orderBy: { createdAt: 'desc' },
      });

      // Count applications by status
      const counts = await Promise.all([
        prisma.application.count({ where: { userId, status: 'PENDING' } }),
        prisma.application.count({ where: { userId, status: 'REVIEWED' } }),
        prisma.application.count({ where: { userId, status: 'ACCEPTED' } }),
        prisma.application.count({ where: { userId, status: 'REJECTED' } }),
      ]);

      const statusCounts = {
        PENDING: counts[0],
        REVIEWED: counts[1],
        ACCEPTED: counts[2],
        REJECTED: counts[3],
        TOTAL: counts.reduce((a, b) => a + b, 0)
      };

      res.json({
        success: true,
        data: applications,
        meta: { statusCounts }
      });
    } catch (error) {
      console.error('Get applications error:', error);
      res.status(500).json({ 
        success: false,
        error: 'Failed to fetch applications',
        message: 'An error occurred while fetching your applications' 
      });
    }
  }

  async getApplicationById(req, res) {
    try {
      const userId = req.user.userId;
      const { id } = req.params;
      
      if (isNaN(id)) {
        return res.status(400).json({ 
          success: false,
          error: 'Invalid ID',
          message: 'Application ID must be a number' 
        });
      }

      const application = await prisma.application.findFirst({
        where: { 
          id: parseInt(id),
          userId 
        },
        include: {
          vacancy: {
            select: {
              id: true,
              title: true,
              company: true,
              location: true,
              salary: true,
              description: true,
              requirements: true,
            },
          },
        },
      });

      if (!application) {
        return res.status(404).json({ 
          success: false,
          error: 'Not found',
          message: 'Application not found or you do not have permission to view it' 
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

  async applyToJob(req, res) {
    try {
      const userId = req.user.userId;
      const { vacancyId, coverLetter, resume } = req.body;

      // Validation
      if (!vacancyId) {
        return res.status(400).json({ 
          success: false,
          error: 'Validation error',
          message: 'Vacancy ID is required' 
        });
      }

      if (isNaN(vacancyId)) {
        return res.status(400).json({ 
          success: false,
          error: 'Validation error',
          message: 'Vacancy ID must be a number' 
        });
      }

      // Check if vacancy exists and is active
      const vacancy = await prisma.vacancy.findUnique({
        where: { 
          id: parseInt(vacancyId),
          isActive: true 
        },
      });

      if (!vacancy) {
        return res.status(404).json({ 
          success: false,
          error: 'Not found',
          message: 'Vacancy not found or is no longer active' 
        });
      }

      // Check if already applied
      const existingApplication = await prisma.application.findFirst({
        where: { 
          userId, 
          vacancyId: parseInt(vacancyId) 
        },
      });

      if (existingApplication) {
        return res.status(400).json({ 
          success: false,
          error: 'Application failed',
          message: 'You have already applied to this vacancy' 
        });
      }

      // Create application
      const application = await prisma.application.create({
        data: {
          userId,
          vacancyId: parseInt(vacancyId),
          coverLetter: coverLetter || null,
          resume: resume || null,
        },
        include: {
          vacancy: {
            select: { 
              title: true, 
              company: true 
            },
          },
        },
      });

      res.status(201).json({ 
        success: true,
        message: 'Application submitted successfully', 
        data: application 
      });
    } catch (error) {
      console.error('Apply job error:', error);
      res.status(500).json({ 
        success: false,
        error: 'Failed to submit application',
        message: 'An error occurred while submitting your application' 
      });
    }
  }

  async updateApplication(req, res) {
    try {
      const userId = req.user.userId;
      const { id } = req.params;
      const { coverLetter, resume } = req.body;

      if (isNaN(id)) {
        return res.status(400).json({ 
          success: false,
          error: 'Invalid ID',
          message: 'Application ID must be a number' 
        });
      }

      // Check if application exists and belongs to user
      const existingApplication = await prisma.application.findFirst({
        where: { 
          id: parseInt(id),
          userId 
        },
      });

      if (!existingApplication) {
        return res.status(404).json({ 
          success: false,
          error: 'Not found',
          message: 'Application not found or you do not have permission to update it' 
        });
      }

      // Only allow updates if status is PENDING
      if (existingApplication.status !== 'PENDING') {
        return res.status(400).json({ 
          success: false,
          error: 'Update not allowed',
          message: 'You can only update applications with PENDING status' 
        });
      }

      const application = await prisma.application.update({
        where: { id: parseInt(id) },
        data: {
          coverLetter: coverLetter !== undefined ? coverLetter : existingApplication.coverLetter,
          resume: resume !== undefined ? resume : existingApplication.resume,
        },
        include: {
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
        message: 'Application updated successfully', 
        data: application 
      });
    } catch (error) {
      console.error('Update application error:', error);
      res.status(500).json({ 
        success: false,
        error: 'Failed to update application',
        message: 'An error occurred while updating your application' 
      });
    }
  }

  async cancelApplication(req, res) {
    try {
      const userId = req.user.userId;
      const { id } = req.params;

      if (isNaN(id)) {
        return res.status(400).json({ 
          success: false,
          error: 'Invalid ID',
          message: 'Application ID must be a number' 
        });
      }

      // Check if application exists and belongs to user
      const existingApplication = await prisma.application.findFirst({
        where: { 
          id: parseInt(id),
          userId 
        },
      });

      if (!existingApplication) {
        return res.status(404).json({ 
          success: false,
          error: 'Not found',
          message: 'Application not found or you do not have permission to cancel it' 
        });
      }

      // Only allow cancellation if status is PENDING
      if (existingApplication.status !== 'PENDING') {
        return res.status(400).json({ 
          success: false,
          error: 'Cancellation not allowed',
          message: 'You can only cancel applications with PENDING status' 
        });
      }

      await prisma.application.delete({
        where: { id: parseInt(id) },
      });

      res.json({ 
        success: true,
        message: 'Application cancelled successfully' 
      });
    } catch (error) {
      console.error('Cancel application error:', error);
      res.status(500).json({ 
        success: false,
        error: 'Failed to cancel application',
        message: 'An error occurred while cancelling your application' 
      });
    }
  }

  async getMyProfile(req, res) {
    try {
      const userId = req.user.userId;

      const user = await prisma.user.findUnique({
        where: { id: userId },
        select: {
          id: true,
          email: true,
          name: true,
          role: true,
          createdAt: true,
          _count: {
            select: { applications: true }
          },
          applications: {
            take: 5,
            orderBy: { createdAt: 'desc' },
            include: {
              vacancy: {
                select: {
                  title: true,
                  company: true,
                  location: true,
                }
              }
            }
          }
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
      console.error('Get profile error:', error);
      res.status(500).json({ 
        success: false,
        error: 'Failed to fetch profile',
        message: 'An error occurred while fetching your profile' 
      });
    }
  }

  async updateMyProfile(req, res) {
    try {
      const userId = req.user.userId;
      const { name, email, currentPassword, newPassword } = req.body;

      // Get current user
      const currentUser = await prisma.user.findUnique({
        where: { id: userId }
      });

      if (!currentUser) {
        return res.status(404).json({ 
          success: false,
          error: 'Not found',
          message: 'User not found' 
        });
      }

      const updateData = {};

      // Update name if provided
      if (name) {
        updateData.name = name;
      }

      // Update email if provided
      if (email && email !== currentUser.email) {
        // Check if email is already in use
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
        updateData.email = email;
      }

      // Update password if provided
      if (newPassword) {
        if (!currentPassword) {
          return res.status(400).json({ 
            success: false,
            error: 'Validation error',
            message: 'Current password is required to set new password' 
          });
        }

        // Verify current password
        const bcrypt = require('bcryptjs');
        const isValidPassword = await bcrypt.compare(currentPassword, currentUser.password);
        if (!isValidPassword) {
          return res.status(400).json({ 
            success: false,
            error: 'Validation error',
            message: 'Current password is incorrect' 
          });
        }

        if (newPassword.length < 6) {
          return res.status(400).json({ 
            success: false,
            error: 'Validation error',
            message: 'New password must be at least 6 characters long' 
          });
        }

        updateData.password = await bcrypt.hash(newPassword, 10);
      }

      // If no updates, return early
      if (Object.keys(updateData).length === 0) {
        return res.status(400).json({ 
          success: false,
          error: 'No changes',
          message: 'No data provided for update' 
        });
      }

      const updatedUser = await prisma.user.update({
        where: { id: userId },
        data: updateData,
        select: {
          id: true,
          email: true,
          name: true,
          role: true,
          createdAt: true,
        }
      });

      // Update session if email or name changed
      if (req.session) {
        if (updateData.email) req.session.userEmail = updateData.email;
        if (updateData.name) req.session.userName = updateData.name;
      }

      res.json({ 
        success: true,
        message: 'Profile updated successfully', 
        data: updatedUser 
      });
    } catch (error) {
      console.error('Update profile error:', error);
      res.status(500).json({ 
        success: false,
        error: 'Failed to update profile',
        message: 'An error occurred while updating your profile' 
      });
    }
  }
}

module.exports = new MemberController();