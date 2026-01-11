const request = require('supertest');
const app = require('../../app');
const { PrismaClient } = require('@prisma/client');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');

const prisma = new PrismaClient();

describe('Admin Integration Tests', () => {
  let adminToken;
  let memberToken;
  let adminUser;
  let memberUser;
  let testVacancy;
  let testApplication;

  beforeAll(async () => {
    // Clean up test data
    await prisma.application.deleteMany({});
    await prisma.vacancy.deleteMany({});
    await prisma.user.deleteMany({});

    // Create test admin user
    const adminPassword = await bcrypt.hash('admin123', 10);
    adminUser = await prisma.user.create({
      data: {
        email: 'admin.test@jobportal.com',
        password: adminPassword,
        name: 'Test Admin',
        role: 'ADMIN'
      }
    });

    // Create test member user
    const memberPassword = await bcrypt.hash('member123', 10);
    memberUser = await prisma.user.create({
      data: {
        email: 'member.test@jobportal.com',
        password: memberPassword,
        name: 'Test Member',
        role: 'MEMBER'
      }
    });

    // Create test vacancy
    testVacancy = await prisma.vacancy.create({
      data: {
        title: 'Test Developer',
        company: 'Test Company',
        location: 'Test City',
        description: 'Test description',
        requirements: 'Test requirements',
        isActive: true
      }
    });

    // Create test application
    testApplication = await prisma.application.create({
      data: {
        userId: memberUser.id,
        vacancyId: testVacancy.id,
        coverLetter: 'Test cover letter',
        status: 'PENDING'
      }
    });

    // Generate tokens
    adminToken = jwt.sign(
      { userId: adminUser.id, email: adminUser.email, role: adminUser.role },
      process.env.JWT_SECRET
    );

    memberToken = jwt.sign(
      { userId: memberUser.id, email: memberUser.email, role: memberUser.role },
      process.env.JWT_SECRET
    );
  });

  afterAll(async () => {
    await prisma.$disconnect();
  });

  describe('GET /api/admin/dashboard', () => {
    it('should return dashboard stats for admin', async () => {
      const response = await request(app)
        .get('/api/admin/dashboard')
        .set('Authorization', `Bearer ${adminToken}`)
        .expect('Content-Type', /json/)
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data).toHaveProperty('users');
      expect(response.body.data).toHaveProperty('vacancies');
      expect(response.body.data).toHaveProperty('applications');
    });

    it('should reject non-admin users', async () => {
      const response = await request(app)
        .get('/api/admin/dashboard')
        .set('Authorization', `Bearer ${memberToken}`)
        .expect('Content-Type', /json/)
        .expect(403);

      expect(response.body.error).toBe('Forbidden');
    });

    it('should reject unauthorized access', async () => {
      const response = await request(app)
        .get('/api/admin/dashboard')
        .expect('Content-Type', /json/)
        .expect(401);

      expect(response.body.error).toBe('Access token required');
    });
  });

  describe('GET /api/admin/users', () => {
    it('should return users list for admin', async () => {
      const response = await request(app)
        .get('/api/admin/users')
        .set('Authorization', `Bearer ${adminToken}`)
        .expect('Content-Type', /json/)
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(Array.isArray(response.body.data)).toBe(true);
      expect(response.body.meta).toHaveProperty('total');
    });

    it('should filter users by role', async () => {
      const response = await request(app)
        .get('/api/admin/users?role=MEMBER')
        .set('Authorization', `Bearer ${adminToken}`)
        .expect('Content-Type', /json/)
        .expect(200);

      expect(response.body.success).toBe(true);
      response.body.data.forEach(user => {
        expect(user.role).toBe('MEMBER');
      });
    });

    it('should search users by email or name', async () => {
      const response = await request(app)
        .get(`/api/admin/users?search=${encodeURIComponent('Test Member')}`)
        .set('Authorization', `Bearer ${adminToken}`)
        .expect('Content-Type', /json/)
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data.length).toBeGreaterThan(0);
    });
  });

  describe('POST /api/admin/users', () => {
    it('should create new user as admin', async () => {
      const newUser = {
        email: 'new.user@test.com',
        password: 'password123',
        name: 'New User',
        role: 'MEMBER'
      };

      const response = await request(app)
        .post('/api/admin/users')
        .set('Authorization', `Bearer ${adminToken}`)
        .send(newUser)
        .expect('Content-Type', /json/)
        .expect(201);

      expect(response.body.success).toBe(true);
      expect(response.body.message).toBe('User created successfully');
      expect(response.body.data).toHaveProperty('id');
      expect(response.body.data.email).toBe(newUser.email);
    });

    it('should validate user data', async () => {
      const invalidUser = {
        email: 'invalid-email',
        password: '123',
        name: ''
      };

      const response = await request(app)
        .post('/api/admin/users')
        .set('Authorization', `Bearer ${adminToken}`)
        .send(invalidUser)
        .expect('Content-Type', /json/)
        .expect(400);

      expect(response.body.success).toBe(false);
      expect(response.body.error).toBe('Validation error');
    });

    it('should reject duplicate email', async () => {
      const duplicateUser = {
        email: 'admin.test@jobportal.com', // Existing email
        password: 'password123',
        name: 'Duplicate User',
        role: 'MEMBER'
      };

      const response = await request(app)
        .post('/api/admin/users')
        .set('Authorization', `Bearer ${adminToken}`)
        .send(duplicateUser)
        .expect('Content-Type', /json/)
        .expect(400);

      expect(response.body.success).toBe(false);
      expect(response.body.error).toBe('Creation failed');
    });
  });

  describe('PUT /api/admin/users/:id', () => {
    it('should update user as admin', async () => {
      const updateData = {
        name: 'Updated Name',
        email: 'updated.email@test.com',
        role: 'MEMBER'
      };

      const response = await request(app)
        .put(`/api/admin/users/${memberUser.id}`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send(updateData)
        .expect('Content-Type', /json/)
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.message).toBe('User updated successfully');
      expect(response.body.data.name).toBe(updateData.name);
    });

    it('should not allow self role change', async () => {
      const updateData = {
        role: 'MEMBER' // Admin trying to change own role
      };

      const response = await request(app)
        .put(`/api/admin/users/${adminUser.id}`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send(updateData)
        .expect('Content-Type', /json/)
        .expect(400);

      expect(response.body.success).toBe(false);
      expect(response.body.error).toBe('Operation not allowed');
    });
  });

  describe('DELETE /api/admin/users/:id', () => {
    let userToDelete;

    beforeEach(async () => {
      // Create a user to delete
      userToDelete = await prisma.user.create({
        data: {
          email: `delete.test${Date.now()}@test.com`,
          password: await bcrypt.hash('password123', 10),
          name: 'User to Delete',
          role: 'MEMBER'
        }
      });
    });

    it('should delete user as admin', async () => {
      const response = await request(app)
        .delete(`/api/admin/users/${userToDelete.id}`)
        .set('Authorization', `Bearer ${adminToken}`)
        .expect('Content-Type', /json/)
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.message).toBe('User deleted successfully');

      // Verify user is deleted
      const deletedUser = await prisma.user.findUnique({
        where: { id: userToDelete.id }
      });
      expect(deletedUser).toBeNull();
    });

    it('should not allow self deletion', async () => {
      const response = await request(app)
        .delete(`/api/admin/users/${adminUser.id}`)
        .set('Authorization', `Bearer ${adminToken}`)
        .expect('Content-Type', /json/)
        .expect(400);

      expect(response.body.success).toBe(false);
      expect(response.body.error).toBe('Operation not allowed');
    });
  });

  describe('GET /api/admin/applications', () => {
    it('should return applications list for admin', async () => {
      const response = await request(app)
        .get('/api/admin/applications')
        .set('Authorization', `Bearer ${adminToken}`)
        .expect('Content-Type', /json/)
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(Array.isArray(response.body.data)).toBe(true);
      expect(response.body.data.length).toBeGreaterThan(0);
    });

    it('should filter applications by status', async () => {
      const response = await request(app)
        .get('/api/admin/applications?status=PENDING')
        .set('Authorization', `Bearer ${adminToken}`)
        .expect('Content-Type', /json/)
        .expect(200);

      expect(response.body.success).toBe(true);
      response.body.data.forEach(app => {
        expect(app.status).toBe('PENDING');
      });
    });
  });

  describe('PUT /api/admin/applications/:id/status', () => {
    it('should update application status as admin', async () => {
      const updateData = {
        status: 'REVIEWED'
      };

      const response = await request(app)
        .put(`/api/admin/applications/${testApplication.id}/status`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send(updateData)
        .expect('Content-Type', /json/)
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.message).toBe('Application status updated successfully');
      expect(response.body.data.status).toBe('REVIEWED');
    });

    it('should validate status value', async () => {
      const updateData = {
        status: 'INVALID_STATUS'
      };

      const response = await request(app)
        .put(`/api/admin/applications/${testApplication.id}/status`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send(updateData)
        .expect('Content-Type', /json/)
        .expect(400);

      expect(response.body.success).toBe(false);
      expect(response.body.error).toBe('Validation error');
    });
  });

  describe('Admin View Routes', () => {
    it('should serve admin dashboard page', async () => {
      // Mock session for view routes
      const agent = request.agent(app);
      
      // First login to establish session
      await agent
        .post('/auth/login')
        .send({
          email: 'admin.test@jobportal.com',
          password: 'admin123'
        })
        .expect(302); // Redirect after login

      const response = await agent
        .get('/admin')
        .expect('Content-Type', /html/)
        .expect(200);

      expect(response.text).toContain('Admin Dashboard');
    });

    it('should redirect non-admin users from admin routes', async () => {
      const agent = request.agent(app);
      
      // Login as member
      await agent
        .post('/auth/login')
        .send({
          email: 'member.test@jobportal.com',
          password: 'member123'
        })
        .expect(302);

      const response = await agent
        .get('/admin')
        .expect(403); // Forbidden

      expect(response.text).toContain('Access Denied');
    });

    it('should redirect unauthenticated users to login', async () => {
      await request(app)
        .get('/admin')
        .expect(302) // Redirect to login
        .expect('Location', /auth\/login/);
    });
  });

  describe('Error Handling', () => {
    it('should handle invalid user ID', async () => {
      const response = await request(app)
        .get('/api/admin/users/invalid-id')
        .set('Authorization', `Bearer ${adminToken}`)
        .expect('Content-Type', /json/)
        .expect(400);

      expect(response.body.success).toBe(false);
      expect(response.body.error).toBe('Invalid ID');
    });

    it('should handle non-existent user', async () => {
      const response = await request(app)
        .get('/api/admin/users/999999')
        .set('Authorization', `Bearer ${adminToken}`)
        .expect('Content-Type', /json/)
        .expect(404);

      expect(response.body.success).toBe(false);
      expect(response.body.error).toBe('Not found');
    });
  });
});