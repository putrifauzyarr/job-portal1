const { PrismaClient } = require('@prisma/client');
const bcrypt = require('bcryptjs');

const prisma = new PrismaClient();

async function main() {
  console.log('🌱 Starting seed...');

  try {
    // Clear existing data
    await prisma.application.deleteMany({});
    await prisma.vacancy.deleteMany({});
    await prisma.user.deleteMany({});

    console.log('🧹 Cleared existing data');

    // Hash passwords
    const adminPassword = await bcrypt.hash('admin123', 10);
    const memberPassword = await bcrypt.hash('member123', 10);
    const testMemberPassword = await bcrypt.hash('password123', 10);

    // Create users
    const admin = await prisma.user.create({
      data: {
        email: 'admin@jobportal.com',
        password: adminPassword,
        name: 'Administrator',
        role: 'ADMIN',
      },
    });

    const member1 = await prisma.user.create({
      data: {
        email: 'member@jobportal.com',
        password: memberPassword,
        name: 'John Doe',
        role: 'MEMBER',
      },
    });

    const member2 = await prisma.user.create({
      data: {
        email: 'jane@example.com',
        password: testMemberPassword,
        name: 'Jane Smith',
        role: 'MEMBER',
      },
    });

    console.log('👥 Created users');

    // Create vacancies
    const vacancies = await prisma.vacancy.createMany({
      data: [
        {
          title: 'Full Stack Developer',
          company: 'TechCorp Indonesia',
          location: 'Jakarta',
          salary: 'Rp 15.000.000 - Rp 25.000.000',
          description: 'We are looking for a talented Full Stack Developer to join our growing team. You will be responsible for developing and maintaining web applications.',
          requirements: 'Minimum 3 years experience with Node.js and React, strong understanding of databases, experience with cloud platforms.',
        },
        {
          title: 'UX/UI Designer',
          company: 'Creative Studio',
          location: 'Bandung',
          salary: 'Rp 10.000.000 - Rp 18.000.000',
          description: 'Join our creative team as a UX/UI Designer. You will design user-friendly interfaces and create engaging user experiences.',
          requirements: 'Portfolio required, proficiency in Figma/Sketch, understanding of user-centered design principles.',
        },
        {
          title: 'Data Analyst',
          company: 'Data Insights Co',
          location: 'Remote',
          salary: 'Rp 12.000.000 - Rp 20.000.000',
          description: 'Analyze data to provide insights for business decisions. Work with various data sources and create reports.',
          requirements: 'Strong SQL skills, experience with Python/R, knowledge of data visualization tools.',
        },
        {
          title: 'DevOps Engineer',
          company: 'Cloud Solutions',
          location: 'Surabaya',
          salary: 'Rp 18.000.000 - Rp 30.000.000',
          description: 'Build and maintain our cloud infrastructure. Implement CI/CD pipelines and ensure system reliability.',
          requirements: 'Experience with AWS/GCP, Docker, Kubernetes, infrastructure as code.',
          isActive: false,
        },
        {
          title: 'Mobile Developer',
          company: 'App Innovations',
          location: 'Yogyakarta',
          salary: 'Rp 13.000.000 - Rp 22.000.000',
          description: 'Develop mobile applications for iOS and Android platforms using React Native.',
          requirements: 'Experience with React Native, knowledge of native iOS/Android development.',
        },
      ],
    });

    console.log('💼 Created vacancies');

    // Get created vacancies for applications
    const createdVacancies = await prisma.vacancy.findMany();

    // Create some applications
    const applications = await prisma.application.createMany({
      data: [
        {
          userId: member1.id,
          vacancyId: createdVacancies[0].id,
          coverLetter: 'I am very interested in this position and believe my skills match your requirements.',
          status: 'PENDING',
        },
        {
          userId: member2.id,
          vacancyId: createdVacancies[0].id,
          coverLetter: 'I have extensive experience with Node.js and React. Looking forward to discussing this opportunity.',
          status: 'REVIEWED',
        },
        {
          userId: member1.id,
          vacancyId: createdVacancies[1].id,
          coverLetter: 'As a creative professional, I am excited about this UX/UI Designer position.',
          status: 'ACCEPTED',
        },
        {
          userId: member2.id,
          vacancyId: createdVacancies[2].id,
          coverLetter: 'My background in data analysis makes me a strong candidate for this role.',
          status: 'REJECTED',
        },
      ],
    });

    console.log('📄 Created applications');

    console.log('✅ Seed completed successfully!');
    console.log(`📊 Created: ${vacancies.count} vacancies, ${applications.count} applications`);
    
  } catch (error) {
    console.error('❌ Error during seeding:', error);
    throw error;
  }
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });