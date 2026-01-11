const request = require('supertest');
const app = require('../../app');
const { PrismaClient } = require('@prisma/client');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');

const prisma = new PrismaClient();

describe('Vacancies Integration Tests', () => {
  let adminToken;
  let memberToken;
  let adminUser;
  let memberUser;
  let testVacancy;
  let testVacancy2;

  beforeAll(async () => {
    // Clean up test data
    await prisma.application.deleteMany({});
    await prisma.vacancy.deleteMany({});
    await prisma.user.deleteMany({});

    // Create test admin user
    const adminPassword = await bcrypt.hash('admin123', 10);
    adminUser = await prisma.user.create({
      data: {
        email: 'vacancy.admin@jobportal.com',
        password: adminPassword,
        name: 'Vacancy Admin',
        role: 'ADMIN'
      }
    });

    // Create test member user
    const memberPassword = await bcrypt.hash('member123', 10);
    memberUser = await prisma.user.create({
      data: {
        email: 'vacancy.member@jobportal.com',
        password: memberPassword,
        name: 'Vacancy Member',
        role: 'MEMBER'
      }
    });

    // Create test vacancies
    testVacancy = await prisma.vacancy.create({
      data: {
        title: 'Senior Developer',
        company: 'Tech Corp',
        location: 'Jakarta',
        salary: 'Rp 20.000.000 - Rp 30.000.000',
        description: 'We are looking for a senior developer...',
        requirements: '5+ years experience, Node.js, React',
        isActive: true
      }
    });

    testVacancy2 = await prisma.vacancy.create({
      data: {
        title: 'UX Designer',
        company: 'Design Studio',
        location: 'Bandung',
        salary: 'Rp 15.000.000 - Rp 22.000.000',
        description: 'Join our design team...',
        requirements: '3+ years experience, Figma, UI/UX',
        isActive: false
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

  describe('Public Vacancy Routes', () => {
    describe('GET /api/vacancies', () => {
      it('should return public vacancies list', async () => {
        const response = await request(app)
          .get('/api/vacancies')
          .expect('Content-Type', /json/)
          .expect(200);

        expect(response.body.success).toBe(true);
        expect(Array.isArray(response.body.data)).toBe(true);
        expect(response.body.data.length).toBeGreaterThan(0);
        
        // Should only return active vacancies for public
        response.body.data.forEach(vacancy => {
          expect(vacancy.isActive).toBe(true);
        });
      });

      it('should support search functionality', async () => {
        const response = await request(app)
          .get('/api/vacancies?search=Developer')
          .expect('Content-Type', /json/)
          .expect(200);

        expect(response.body.success).toBe(true);
        expect(response.body.data.length).toBeGreaterThan(0);
        response.body.data.forEach(vacancy => {
          expect(vacancy.title).toContain('Developer');
        });
      });

      it('should support location filtering', async () => {
        const response = await request(app)
          .get('/api/vacancies?location=Jakarta')
          .expect('Content-Type', /json/)
          .expect(200);

        expect(response.body.success).toBe(true);
        response.body.data.forEach(vacancy => {
          expect(vacancy.location).toBe('Jakarta');
        });
      });

      it('should support pagination', async () => {
        const response = await request(app)
          .get('/api/vacancies?page=1&limit=1')
          .expect('Content-Type', /json/)
          .expect(200);

        expect(response.body.success).toBe(true);
        expect(response.body.data.length).toBe(1);
        expect(response.body.meta).toHaveProperty('page', 1);
        expect(response.body.meta).toHaveProperty('limit', 1);
        expect(response.body.meta).toHaveProperty('total');
        expect(response.body.meta).toHaveProperty('pages');
      });
    });

    describe('GET /jobs (view)', () => {
      it('should serve job listings page', async () => {
        const response = await request(app)
          .get('/jobs')
          .expect('Content-Type', /html/)
          .expect(200);

        expect(response.text).toContain('Find Your Next Career Opportunity');
        expect(response.text).toContain('Available Jobs');
      });

      it('should display search results', async () => {
        const response = await request(app)
          .get('/jobs?search=Developer')
          .expect('Content-Type', /html/)
          .expect(200);

        expect(response.text).toContain('Senior Developer');
      });

      it('should display location filter', async () => {
        const response = await request(app)
          .get('/jobs?location=Jakarta')
          .expect('Content-Type', /html/)
          .expect(200);

        expect(response.text).toContain('Jakarta');
      });
    });

    describe('GET /jobs/:id (view)', () => {
      it('should serve job details page for authenticated users', async () => {
        const agent = request.agent(app);
        
        // Login first
        await agent
          .post('/auth/login')
          .send({
            email: 'vacancy.member@jobportal.com',
            password: 'member123'
          })
          .expect(302);

        const response = await agent
          .get(`/jobs/${testVacancy.id}`)
          .expect('Content-Type', /html/)
          .expect(200);

        expect(response.text).toContain('Senior Developer');
        expect(response.text).toContain('Tech Corp');
        expect(response.text).toContain('Apply Now');
      });

      it('should redirect unauthenticated users to login', async () => {
        await request(app)
          .get(`/jobs/${testVacancy.id}`)
          .expect(302)
          .expect('Location', /auth\/login/);
      });

      it('should show 404 for non-existent job', async () => {
        const agent = request.agent(app);
        
        // Login first
        await agent
          .post('/auth/login')
          .send({
            email: 'vacancy.member@jobportal.com',
            password: 'member123'
          })
          .expect(302);

        const response = await agent
          .get('/jobs/999999')
          .expect('Content-Type', /html/)
          .expect(404);

        expect(response.text).toContain('Job Not Found');
      });
    });
  });

  describe('Protected Vacancy Routes', () => {
    describe('GET /api/vacancies/:id', () => {
      it('should return vacancy details for authenticated users', async () => {
        const response = await request(app)
          .get(`/api/vacancies/${testVacancy.id}`)
          .set('Authorization', `Bearer ${memberToken}`)
          .expect('Content-Type', /json/)
          .expect(200);

        expect(response.body.success).toBe(true);
        expect(response.body.data).toHaveProperty('id', testVacancy.id);
        expect(response.body.data).toHaveProperty('title', testVacancy.title);
        expect(response.body.data).toHaveProperty('company', testVacancy.company);
        expect(response.body).toHaveProperty('hasApplied');
      });

      it('should reject unauthenticated requests', async () => {
        const response = await request(app)
          .get(`/api/vacancies/${testVacancy.id}`)
          .expect('Content-Type', /json/)
          .expect(401);

        expect(response.body.error).toBe('Access token required');
      });

      it('should return 404 for non-existent vacancy', async () => {
        const response = await request(app)
          .get('/api/vacancies/999999')
          .set('Authorization', `Bearer ${memberToken}`)
          .expect('Content-Type', /json/)
          .expect(404);

        expect(response.body.success).toBe(false);
        expect(response.body.error).toBe('Not found');
      });
    });

    describe('Admin-Only Vacancy Routes', () => {
      describe('POST /api/vacancies', () => {
        it('should create new vacancy as admin', async () => {
          const newVacancy = {
            title: 'New Test Vacancy',
            company: 'Test Company',
            location: 'Test City',
            description: 'Test description',
            requirements: 'Test requirements',
            salary: 'Rp 10.000.000 - Rp 15.000.000'
          };

          const response = await request(app)
            .post('/api/vacancies')
            .set('Authorization', `Bearer ${adminToken}`)
            .send(newVacancy)
            .expect('Content-Type', /json/)
            .expect(201);

          expect(response.body.success).toBe(true);
          expect(response.body.message).toBe('Vacancy created successfully');
          expect(response.body.data).toHaveProperty('id');
          expect(response.body.data.title).toBe(newVacancy.title);
        });

        it('should validate required fields', async () => {
          const incompleteVacancy = {
            title: 'Test Vacancy'
            // Missing other required fields
          };

          const response = await request(app)
            .post('/api/vacancies')
            .set('Authorization', `Bearer ${adminToken}`)
            .send(incompleteVacancy)
            .expect('Content-Type', /json/)
            .expect(400);

          expect(response.body.success).toBe(false);
          expect(response.body.error).toBe('Validation error');
        });

        it('should reject non-admin users', async () => {
          const newVacancy = {
            title: 'Member Created Vacancy',
            company: 'Test Company',
            location: 'Test City',
            description: 'Test description',
            requirements: 'Test requirements'
          };

          const response = await request(app)
            .post('/api/vacancies')
            .set('Authorization', `Bearer ${memberToken}`)
            .send(newVacancy)
            .expect('Content-Type', /json/)
            .expect(403);

          expect(response.body.error).toBe('Forbidden');
        });
      });

      describe('PUT /api/vacancies/:id', () => {
        it('should update vacancy as admin', async () => {
          const updateData = {
            title: 'Updated Developer Position',
            company: 'Updated Company',
            location: 'Updated City',
            description: 'Updated description',
            requirements: 'Updated requirements',
            isActive: false
          };

          const response = await request(app)
            .put(`/api/vacancies/${testVacancy.id}`)
            .set('Authorization', `Bearer ${adminToken}`)
            .send(updateData)
            .expect('Content-Type', /json/)
            .expect(200);

          expect(response.body.success).toBe(true);
          expect(response.body.message).toBe('Vacancy updated successfully');
          expect(response.body.data.title).toBe(updateData.title);
          expect(response.body.data.company).toBe(updateData.company);
          expect(response.body.data.isActive).toBe(updateData.isActive);
        });

        it('should reject non-admin users', async () => {
          const updateData = {
            title: 'Unauthorized Update'
          };

          const response = await request(app)
            .put(`/api/vacancies/${testVacancy.id}`)
            .set('Authorization', `Bearer ${memberToken}`)
            .send(updateData)
            .expect('Content-Type', /json/)
            .expect(403);

          expect(response.body.error).toBe('Forbidden');
        });
      });

      describe('DELETE /api/vacancies/:id', () => {
        let vacancyToDelete;

        beforeEach(async () => {
          // Create a vacancy to delete
          vacancyToDelete = await prisma.vacancy.create({
            data: {
              title: 'Vacancy to Delete',
              company: 'Delete Test',
              location: 'Test City',
              description: 'Test description',
              requirements: 'Test requirements',
              isActive: true
            }
          });
        });

        it('should delete vacancy as admin', async () => {
          const response = await request(app)
            .delete(`/api/vacancies/${vacancyToDelete.id}`)
            .set('Authorization', `Bearer ${adminToken}`)
            .expect('Content-Type', /json/)
            .expect(200);

          expect(response.body.success).toBe(true);
          expect(response.body.message).toBe('Vacancy deleted successfully');

          // Verify vacancy is deleted
          const deletedVacancy = await prisma.vacancy.findUnique({
            where: { id: vacancyToDelete.id }
          });
          expect(deletedVacancy).toBeNull();
        });

        it('should reject non-admin users', async () => {
          const response = await request(app)
            .delete(`/api/vacancies/${testVacancy.id}`)
            .set('Authorization', `Bearer ${memberToken}`)
            .expect('Content-Type', /json/)
            .expect(403);

          expect(response.body.error).toBe('Forbidden');
        });
      });

      describe('GET /api/vacancies/admin/all', () => {
        it('should return all vacancies for admin', async () => {
          const response = await request(app)
            .get('/api/vacancies/admin/all?activeOnly=false')
            .set('Authorization', `Bearer ${adminToken}`)
            .expect('Content-Type', /json/)
            .expect(200);

          expect(response.body.success).toBe(true);
          expect(response.body.data.length).toBeGreaterThan(1);
          
          // Should include both active and inactive
          const hasActive = response.body.data.some(v => v.isActive);
          const hasInactive = response.body.data.some(v => !v.isActive);
          expect(hasActive).toBe(true);
          expect(hasInactive).toBe(true);
        });

        it('should reject non-admin users', async () => {
          const response = await request(app)
            .get('/api/vacancies/admin/all')
            .set('Authorization', `Bearer ${memberToken}`)
            .expect('Content-Type', /json/)
            .expect(403);

          expect(response.body.error).toBe('Forbidden');
        });
      });
    });

    describe('Member Vacancy Routes', () => {
      describe('POST /jobs/:id/apply', () => {
        it('should allow members to apply for jobs', async () => {
          const agent = request.agent(app);
          
          // Login as member
          await agent
            .post('/auth/login')
            .send({
              email: 'vacancy.member@jobportal.com',
              password: 'member123'
            })
            .expect(302);

          const applyData = {
            coverLetter: 'I am very interested in this position...'
          };

          // Create a new vacancy to apply to
          const newVacancy = await prisma.vacancy.create({
            data: {
              title: 'Job to Apply',
              company: 'Apply Test',
              location: 'Test City',
              description: 'Test description',
              requirements: 'Test requirements',
              isActive: true
            }
          });

          const response = await agent
            .post(`/jobs/${newVacancy.id}/apply`)
            .send(applyData)
            .expect(302); // Redirect after apply

          expect(response.header.location).toBe(`/jobs/${newVacancy.id}`);

          // Verify application was created
          const application = await prisma.application.findFirst({
            where: {
              userId: memberUser.id,
              vacancyId: newVacancy.id
            }
          });
          expect(application).not.toBeNull();
          expect(application.coverLetter).toBe(applyData.coverLetter);
        });

        it('should prevent duplicate applications', async () => {
          const agent = request.agent(app);
          
          // Login as member
          await agent
            .post('/auth/login')
            .send({
              email: 'vacancy.member@jobportal.com',
              password: 'member123'
            })
            .expect(302);

          // Create application
          await prisma.application.create({
            data: {
              userId: memberUser.id,
              vacancyId: testVacancy.id,
              coverLetter: 'First application'
            }
          });

          const applyData = {
            coverLetter: 'Second application attempt'
          };

          const response = await agent
            .post(`/jobs/${testVacancy.id}/apply`)
            .send(applyData)
            .expect(302); // Redirect back

          expect(response.header.location).toBe(`/jobs/${testVacancy.id}`);
        });

        it('should redirect unauthenticated users to login', async () => {
          await request(app)
            .post(`/jobs/${testVacancy.id}/apply`)
            .send({ coverLetter: 'Test' })
            .expect(302)
            .expect('Location', /auth\/login/);
        });
      });
    });
  });

  describe('Vacancy View Routes (Admin)', () => {
    describe('GET /admin/vacancies', () => {
      it('should serve vacancies management page for admin', async () => {
        const agent = request.agent(app);
        
        // Login as admin
        await agent
          .post('/auth/login')
          .send({
            email: 'vacancy.admin@jobportal.com',
            password: 'admin123'
          })
          .expect(302);

        const response = await agent
          .get('/admin/vacancies')
          .expect('Content-Type', /html/)
          .expect(200);

        expect(response.text).toContain('Manage Vacancies');
        expect(response.text).toContain('Senior Developer');
        expect(response.text).toContain('UX Designer');
      });

      it('should redirect non-admin users', async () => {
        const agent = request.agent(app);
        
        // Login as member
        await agent
          .post('/auth/login')
          .send({
            email: 'vacancy.member@jobportal.com',
            password: 'member123'
          })
          .expect(302);

        await agent
          .get('/admin/vacancies')
          .expect(403); // Forbidden
      });
    });

    describe('GET /admin/vacancies/new', () => {
      it('should serve new vacancy form for admin', async () => {
        const agent = request.agent(app);
        
        // Login as admin
        await agent
          .post('/auth/login')
          .send({
            email: 'vacancy.admin@jobportal.com',
            password: 'admin123'
          })
          .expect(302);

        const response = await agent
          .get('/admin/vacancies/new')
          .expect('Content-Type', /html/)
          .expect(200);

        expect(response.text).toContain('Add New Vacancy');
        expect(response.text).toContain('Job Title');
      });
    });

    describe('GET /admin/vacancies/:id/edit', () => {
      it('should serve edit vacancy form for admin', async () => {
        const agent = request.agent(app);
        
        // Login as admin
        await agent
          .post('/auth/login')
          .send({
            email: 'vacancy.admin@jobportal.com',
            password: 'admin123'
          })
          .expect(302);

        const response = await agent
          .get(`/admin/vacancies/${testVacancy.id}/edit`)
          .expect('Content-Type', /html/)
          .expect(200);

        expect(response.text).toContain('Edit Vacancy');
        expect(response.text).toContain(testVacancy.title);
      });

      it('should handle non-existent vacancy', async () => {
        const agent = request.agent(app);
        
        // Login as admin
        await agent
          .post('/auth/login')
          .send({
            email: 'vacancy.admin@jobportal.com',
            password: 'admin123'
          })
          .expect(302);

        await agent
          .get('/admin/vacancies/999999/edit')
          .expect(302); // Redirect back
      });
    });
  });

  describe('Error Handling', () => {
    it('should handle invalid vacancy ID format', async () => {
      const response = await request(app)
        .get('/api/vacancies/not-a-number')
        .set('Authorization', `Bearer ${memberToken}`)
        .expect('Content-Type', /json/)
        .expect(400);

      expect(response.body.success).toBe(false);
      expect(response.body.error).toBe('Invalid ID');
    });

    it('should handle database errors gracefully', async () => {
      // Mock database failure
      jest.spyOn(prisma.vacancy, 'findUnique').mockImplementationOnce(() => {
        throw new Error('Database connection failed');
      });

      const response = await request(app)
        .get(`/api/vacancies/${testVacancy.id}`)
        .set('Authorization', `Bearer ${memberToken}`)
        .expect('Content-Type', /json/)
        .expect(500);

      expect(response.body.success).toBe(false);
      expect(response.body.error).toBe('Failed to fetch vacancy');
    });
  });

  describe('Performance Tests', () => {
    it('should handle multiple concurrent requests', async () => {
      const requests = Array(10).fill(null).map(() => 
        request(app)
          .get('/api/vacancies')
          .expect(200)
      );

      const responses = await Promise.all(requests);
      responses.forEach(response => {
        expect(response.body.success).toBe(true);
      });
    }, 10000); // Increased timeout for concurrent requests

    it('should paginate large result sets efficiently', async () => {
      // Create multiple vacancies
      const vacancies = Array(15).fill(null).map((_, i) => ({
        title: `Test Vacancy ${i + 1}`,
        company: `Company ${i + 1}`,
        location: 'Test City',
        description: 'Test description',
        requirements: 'Test requirements',
        isActive: true
      }));

      await prisma.vacancy.createMany({ data: vacancies });

      const response = await request(app)
        .get('/api/vacancies?page=1&limit=5')
        .expect('Content-Type', /json/)
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data.length).toBe(5);
      expect(response.body.meta.total).toBeGreaterThan(15);
      expect(response.body.meta.pages).toBeGreaterThan(1);
    });
  });
});