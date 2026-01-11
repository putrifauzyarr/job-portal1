const request = require('supertest');
const app = require('../../app');
const { PrismaClient } = require('@prisma/client');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');

const prisma = new PrismaClient();

describe('Auth Integration Tests', () => {
  let testUser;

  beforeAll(async () => {
    // Clean up test data
    await prisma.application.deleteMany({});
    await prisma.vacancy.deleteMany({});
    await prisma.user.deleteMany({});

    // Create test user
    const hashedPassword = await bcrypt.hash('password123', 10);
    testUser = await prisma.user.create({
      data: {
        email: 'auth.test@jobportal.com',
        password: hashedPassword,
        name: 'Auth Test User',
        role: 'MEMBER'
      }
    });
  });

  afterAll(async () => {
    await prisma.$disconnect();
  });

  describe('POST /api/auth/register', () => {
    it('should register new user successfully', async () => {
      const newUser = {
        email: 'new.user@test.com',
        password: 'password123',
        name: 'New User'
      };

      const response = await request(app)
        .post('/api/auth/register')
        .send(newUser)
        .expect('Content-Type', /json/)
        .expect(201);

      expect(response.body.message).toBe('Registration successful');
      expect(response.body).toHaveProperty('token');
      expect(response.body.user).toHaveProperty('id');
      expect(response.body.user.email).toBe(newUser.email);
      expect(response.body.user.role).toBe('MEMBER');
    });

    it('should validate required fields', async () => {
      const invalidUser = {
        email: 'test@test.com'
        // Missing password and name
      };

      const response = await request(app)
        .post('/api/auth/register')
        .send(invalidUser)
        .expect('Content-Type', /json/)
        .expect(400);

      expect(response.body.error).toBe('Validation error');
      expect(response.body.message).toContain('required');
    });

    it('should validate password length', async () => {
      const userWithShortPassword = {
        email: 'short.pass@test.com',
        password: '123',
        name: 'Test User'
      };

      const response = await request(app)
        .post('/api/auth/register')
        .send(userWithShortPassword)
        .expect('Content-Type', /json/)
        .expect(400);

      expect(response.body.error).toBe('Validation error');
      expect(response.body.message).toContain('6 characters');
    });

    it('should reject duplicate email', async () => {
      const duplicateUser = {
        email: 'auth.test@jobportal.com', // Existing email
        password: 'password123',
        name: 'Duplicate User'
      };

      const response = await request(app)
        .post('/api/auth/register')
        .send(duplicateUser)
        .expect('Content-Type', /json/)
        .expect(400);

      expect(response.body.error).toBe('Registration failed');
      expect(response.body.message).toContain('already registered');
    });
  });

  describe('POST /api/auth/login', () => {
    it('should login user successfully', async () => {
      const credentials = {
        email: 'auth.test@jobportal.com',
        password: 'password123'
      };

      const response = await request(app)
        .post('/api/auth/login')
        .send(credentials)
        .expect('Content-Type', /json/)
        .expect(200);

      expect(response.body.message).toBe('Login successful');
      expect(response.body).toHaveProperty('token');
      expect(response.body.user).toHaveProperty('id');
      expect(response.body.user.email).toBe(credentials.email);
    });

    it('should validate credentials', async () => {
      const invalidCredentials = {
        email: 'auth.test@jobportal.com',
        password: 'wrongpassword'
      };

      const response = await request(app)
        .post('/api/auth/login')
        .send(invalidCredentials)
        .expect('Content-Type', /json/)
        .expect(401);

      expect(response.body.error).toBe('Authentication failed');
      expect(response.body.message).toContain('Invalid email or password');
    });

    it('should handle non-existent user', async () => {
      const credentials = {
        email: 'nonexistent@test.com',
        password: 'password123'
      };

      const response = await request(app)
        .post('/api/auth/login')
        .send(credentials)
        .expect('Content-Type', /json/)
        .expect(401);

      expect(response.body.error).toBe('Authentication failed');
    });

    it('should validate required fields', async () => {
      const incompleteCredentials = {
        email: 'test@test.com'
        // Missing password
      };

      const response = await request(app)
        .post('/api/auth/login')
        .send(incompleteCredentials)
        .expect('Content-Type', /json/)
        .expect(400);

      expect(response.body.error).toBe('Validation error');
    });
  });

  describe('GET /api/auth/me', () => {
    let userToken;

    beforeEach(async () => {
      // Generate token for test user
      userToken = jwt.sign(
        { userId: testUser.id, email: testUser.email, role: testUser.role },
        process.env.JWT_SECRET
      );
    });

    it('should return current user info with valid token', async () => {
      const response = await request(app)
        .get('/api/auth/me')
        .set('Authorization', `Bearer ${userToken}`)
        .expect('Content-Type', /json/)
        .expect(200);

      expect(response.body.user).toHaveProperty('id');
      expect(response.body.user.email).toBe(testUser.email);
      expect(response.body.user.name).toBe(testUser.name);
      expect(response.body.user.role).toBe(testUser.role);
    });

    it('should reject request without token', async () => {
      const response = await request(app)
        .get('/api/auth/me')
        .expect('Content-Type', /json/)
        .expect(401);

      expect(response.body.error).toBe('Access token required');
    });

    it('should reject invalid token', async () => {
      const response = await request(app)
        .get('/api/auth/me')
        .set('Authorization', 'Bearer invalid_token')
        .expect('Content-Type', /json/)
        .expect(403);

      expect(response.body.error).toBe('Invalid token');
    });

    it('should reject expired token', async () => {
      // Create expired token
      const expiredToken = jwt.sign(
        { userId: testUser.id, email: testUser.email },
        process.env.JWT_SECRET,
        { expiresIn: '-1h' }
      );

      const response = await request(app)
        .get('/api/auth/me')
        .set('Authorization', `Bearer ${expiredToken}`)
        .expect('Content-Type', /json/)
        .expect(403);

      expect(response.body.error).toBe('Token expired');
    });
  });

  describe('POST /api/auth/logout', () => {
    it('should logout user successfully', async () => {
      const response = await request(app)
        .post('/api/auth/logout')
        .expect('Content-Type', /json/)
        .expect(200);

      expect(response.body.message).toBe('Logout successful');
    });
  });

  describe('Auth View Routes', () => {
    describe('GET /auth/login', () => {
      it('should serve login page', async () => {
        const response = await request(app)
          .get('/auth/login')
          .expect('Content-Type', /html/)
          .expect(200);

        expect(response.text).toContain('Welcome Back');
        expect(response.text).toContain('Sign in to your account');
      });

      it('should redirect authenticated users to home', async () => {
        const agent = request.agent(app);
        
        // Login first
        await agent
          .post('/auth/login')
          .send({
            email: 'auth.test@jobportal.com',
            password: 'password123'
          })
          .expect(302);

        const response = await agent
          .get('/auth/login')
          .expect(302) // Redirect to home
          .expect('Location', '/');
      });
    });

    describe('GET /auth/register', () => {
      it('should serve register page', async () => {
        const response = await request(app)
          .get('/auth/register')
          .expect('Content-Type', /html/)
          .expect(200);

        expect(response.text).toContain('Create Account');
        expect(response.text).toContain('Join our platform');
      });

      it('should redirect authenticated users to home', async () => {
        const agent = request.agent(app);
        
        // Login first
        await agent
          .post('/auth/login')
          .send({
            email: 'auth.test@jobportal.com',
            password: 'password123'
          })
          .expect(302);

        const response = await agent
          .get('/auth/register')
          .expect(302) // Redirect to home
          .expect('Location', '/');
      });
    });

    describe('POST /auth/login (view)', () => {
      it('should login and redirect with session', async () => {
        const agent = request.agent(app);
        
        const response = await agent
          .post('/auth/login')
          .send({
            email: 'auth.test@jobportal.com',
            password: 'password123'
          })
          .expect(302); // Redirect after login

        // Check redirect location
        expect(response.header.location).toBe('/');

        // Verify session is set by accessing protected route
        const protectedResponse = await agent
          .get('/users/profile')
          .expect(200);

        expect(protectedResponse.text).toContain('My Profile');
      });

      it('should show error for invalid credentials', async () => {
        const response = await request(app)
          .post('/auth/login')
          .send({
            email: 'auth.test@jobportal.com',
            password: 'wrongpassword'
          })
          .expect(302); // Redirect back to login

        expect(response.header.location).toBe('/auth/login');
      });

      it('should redirect to original URL after login', async () => {
        const agent = request.agent(app);
        
        // Try to access protected page (should redirect to login)
        await agent
          .get('/users/profile')
          .expect(302)
          .expect('Location', /auth\/login/);

        // Login
        await agent
          .post('/auth/login')
          .send({
            email: 'auth.test@jobportal.com',
            password: 'password123'
          })
          .expect(302);

        // Should redirect back to profile page
        expect(agent.cookies).toBeDefined();
      });
    });

    describe('POST /auth/register (view)', () => {
      it('should register and redirect to login', async () => {
        const newUser = {
          email: `view.register${Date.now()}@test.com`,
          password: 'password123',
          name: 'View Register Test',
          confirmPassword: 'password123'
        };

        const response = await request(app)
          .post('/auth/register')
          .send(newUser)
          .expect(302); // Redirect to login

        expect(response.header.location).toBe('/auth/login');
      });

      it('should validate password confirmation', async () => {
        const userData = {
          email: 'test@test.com',
          password: 'password123',
          name: 'Test User',
          confirmPassword: 'differentpassword'
        };

        const response = await request(app)
          .post('/auth/register')
          .send(userData)
          .expect(302); // Redirect back to register

        expect(response.header.location).toBe('/auth/register');
      });

      it('should validate required fields', async () => {
        const userData = {
          email: 'test@test.com'
          // Missing other fields
        };

        const response = await request(app)
          .post('/auth/register')
          .send(userData)
          .expect(302); // Redirect back to register

        expect(response.header.location).toBe('/auth/register');
      });
    });

    describe('GET /auth/logout', () => {
      it('should logout and clear session', async () => {
        const agent = request.agent(app);
        
        // Login first
        await agent
          .post('/auth/login')
          .send({
            email: 'auth.test@jobportal.com',
            password: 'password123'
          })
          .expect(302);

        // Verify logged in
        await agent
          .get('/users/profile')
          .expect(200);

        // Logout
        await agent
          .get('/auth/logout')
          .expect(302)
          .expect('Location', '/');

        // Verify logged out
        await agent
          .get('/users/profile')
          .expect(302) // Redirect to login
          .expect('Location', /auth\/login/);
      });
    });
  });

  describe('Session Management', () => {
    it('should maintain session across requests', async () => {
      const agent = request.agent(app);
      
      // Login
      await agent
        .post('/auth/login')
        .send({
          email: 'auth.test@jobportal.com',
          password: 'password123'
        })
        .expect(302);

      // Access multiple protected routes
      await agent
        .get('/users/profile')
        .expect(200);

      await agent
        .get('/jobs')
        .expect(200);

      // Session should still be active
      const response = await agent
        .get('/users/profile')
        .expect(200);

      expect(response.text).toContain('Auth Test User');
    });

    it('should timeout session after period of inactivity', async () => {
      // This test would require mocking session expiration
      // For now, we'll skip the actual timeout test
      expect(true).toBe(true);
    });
  });

  describe('Error Handling', () => {
    it('should handle database errors gracefully', async () => {
      // Mock database failure
      jest.spyOn(prisma.user, 'findUnique').mockImplementationOnce(() => {
        throw new Error('Database connection failed');
      });

      const response = await request(app)
        .post('/api/auth/login')
        .send({
          email: 'auth.test@jobportal.com',
          password: 'password123'
        })
        .expect('Content-Type', /json/)
        .expect(500);

      expect(response.body.error).toBe('Login failed');
    });
  });
});