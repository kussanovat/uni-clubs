-- MySQL dump 10.13  Distrib 8.0.46, for Win64 (x86_64)
--
-- Host: localhost    Database: university_clubs_db
-- ------------------------------------------------------
-- Server version	8.0.46

/*!40101 SET @OLD_CHARACTER_SET_CLIENT=@@CHARACTER_SET_CLIENT */;
/*!40101 SET @OLD_CHARACTER_SET_RESULTS=@@CHARACTER_SET_RESULTS */;
/*!40101 SET @OLD_COLLATION_CONNECTION=@@COLLATION_CONNECTION */;
/*!50503 SET NAMES utf8mb4 */;
/*!40103 SET @OLD_TIME_ZONE=@@TIME_ZONE */;
/*!40103 SET TIME_ZONE='+00:00' */;
/*!40014 SET @OLD_UNIQUE_CHECKS=@@UNIQUE_CHECKS, UNIQUE_CHECKS=0 */;
/*!40014 SET @OLD_FOREIGN_KEY_CHECKS=@@FOREIGN_KEY_CHECKS, FOREIGN_KEY_CHECKS=0 */;
/*!40101 SET @OLD_SQL_MODE=@@SQL_MODE, SQL_MODE='NO_AUTO_VALUE_ON_ZERO' */;
/*!40111 SET @OLD_SQL_NOTES=@@SQL_NOTES, SQL_NOTES=0 */;

--
-- Dumping data for table `announcements`
--

LOCK TABLES `announcements` WRITE;
/*!40000 ALTER TABLE `announcements` DISABLE KEYS */;
/*!40000 ALTER TABLE `announcements` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Dumping data for table `categories`
--

LOCK TABLES `categories` WRITE;
/*!40000 ALTER TABLE `categories` DISABLE KEYS */;
INSERT INTO `categories` (`id`, `name`, `description`, `created_at`, `edited_at`) VALUES (1,'Sports & Fitness','Teams, training sessions and friendly competition for every fitness level.','2026-11-15 20:54:58','2026-12-08 10:06:28'),(2,'Arts & Creativity','Drawing, design, crafts and creative projects for all skill levels.','2026-11-15 20:43:20','2026-12-08 10:06:28'),(3,'Business & Entrepreneurship','Business ideas, startups and professional skills with real-world projects.','2026-11-15 20:59:34','2026-12-08 10:06:28'),(4,'Languages & Culture','Language practice and cultural exchange with students from around the world.','2026-11-15 20:59:34','2026-12-08 10:06:28'),(5,'Academic & Science','Subject-focused societies for study groups, talks and hands-on science.','2026-11-15 20:59:34','2026-12-08 10:06:28'),(6,'Community & Volunteering','Volunteering, charity work and projects that support the local community.','2026-11-15 20:59:34','2026-12-08 10:06:28'),(7,'Technology & Engineering','Coding, robotics and engineering projects for builders and tinkerers.','2026-11-26 19:33:00','2026-12-08 10:06:28'),(8,'Music & Performing Arts','Bands, choirs, theatre and live performances on and off campus.','2026-11-26 19:33:00','2026-12-08 10:06:28'),(9,'Media & Publishing','Student media, photography, film, blogging and publishing.','2026-11-26 19:33:00','2026-12-08 10:06:28'),(10,'Politics & Debate','Debates, discussions and public speaking on current affairs.','2026-11-26 19:33:00','2026-12-08 10:06:29'),(11,'Social & Recreation','Games, socials and relaxed meet-ups to make friends.','2026-11-26 19:33:00','2026-12-08 10:06:29'),(12,'Wellness & Mindfulness','Wellbeing, yoga, meditation and healthy-living activities.','2026-11-26 19:33:00','2026-12-08 10:06:29');
/*!40000 ALTER TABLE `categories` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Dumping data for table `club_activities`
--

LOCK TABLES `club_activities` WRITE;
/*!40000 ALTER TABLE `club_activities` DISABLE KEYS */;
INSERT INTO `club_activities` (`id`, `club_id`, `activity`, `sort_order`) VALUES (1,1,'Community clean-ups',0),(2,1,'Charity drives',1),(3,1,'Mentoring initiatives',2),(4,2,'Weekly training sessions',0),(5,2,'Friendly tournaments',1),(6,2,'Beginner skill clinics',2),(7,3,'Startup workshops',0),(8,3,'Social enterprise projects',1),(9,3,'Pitch practice',2),(10,4,'Science talks',0),(11,4,'Lab demonstrations',1),(12,4,'Research challenges',2),(13,5,'Open-mic evenings',0),(14,5,'Band rehearsals',1),(15,5,'Campus performances',2),(16,6,'Conversation circles',0),(17,6,'Film and culture nights',1),(18,6,'Korean food workshops',2),(50,10,'eat',0),(51,10,'sleep',1),(52,10,'fun',2);
/*!40000 ALTER TABLE `club_activities` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Dumping data for table `club_applications`
--

LOCK TABLES `club_applications` WRITE;
/*!40000 ALTER TABLE `club_applications` DISABLE KEYS */;
INSERT INTO `club_applications` (`id`, `applicant_id`, `proposed_name`, `category_id`, `banner`, `vice_president_id`, `purpose`, `activities`, `status`, `reviewed_by`, `reviewed_at`, `rejection_reason`, `created_at`, `approved_club_id`) VALUES (1,2,'Chess Club',5,NULL,3,'Help students learn and practise chess.','Weekly sessions and one inter-university tournament.','approved',4,'2026-12-08 15:12:47',NULL,'2026-12-08 15:07:39',9),(2,3,'test342',11,'/images/logo/placeholder-club.png',NULL,'hello world','eat\nsleep\nfun','approved',4,'2026-12-08 16:41:39',NULL,'2026-12-08 16:41:26',10);
/*!40000 ALTER TABLE `club_applications` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Dumping data for table `club_join_requests`
--

LOCK TABLES `club_join_requests` WRITE;
/*!40000 ALTER TABLE `club_join_requests` DISABLE KEYS */;
INSERT INTO `club_join_requests` (`id`, `club_id`, `user_id`, `status`, `requested_at`, `reviewed_at`) VALUES (1,3,3,'pending','2026-12-08 15:44:12',NULL);
/*!40000 ALTER TABLE `club_join_requests` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Dumping data for table `club_memberships`
--

LOCK TABLES `club_memberships` WRITE;
/*!40000 ALTER TABLE `club_memberships` DISABLE KEYS */;
INSERT INTO `club_memberships` (`club_id`, `user_id`, `role`, `joined_at`) VALUES (9,2,'leader','2026-12-08 15:12:47'),(9,3,'assistant','2026-12-08 15:12:47'),(10,3,'leader','2026-12-08 16:41:39');
/*!40000 ALTER TABLE `club_memberships` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Dumping data for table `clubs`
--

LOCK TABLES `clubs` WRITE;
/*!40000 ALTER TABLE `clubs` DISABLE KEYS */;
INSERT INTO `clubs` (`id`, `name`, `category_id`, `description`, `created_at`, `edited_at`, `banner`) VALUES (1,'Volunteering Club',6,'Make a positive difference through practical local community projects.','2026-11-21 23:29:49','2026-11-22 22:22:39','/images/logo/club_logo_id1.jpg'),(2,'Volleyball Club',1,'Train, compete, and enjoy the game with teammates from across campus.','2026-11-21 23:29:49','2026-11-22 22:22:39','/images/logo/club_logo_id2.jpg'),(3,'Enactus',3,'Turn ideas into sustainable projects that create real social impact.','2026-11-21 23:29:49','2026-11-22 22:22:39','/images/logo/club_logo_id3.jpg'),(4,'Science Club',5,'Explore big questions through experiments, talks, and hands-on discovery.','2026-11-21 23:29:49','2026-11-22 22:22:39','/images/logo/club_logo_id4.jpg'),(5,'Music Club',2,'Find your sound, perform together, and celebrate music on campus.','2026-11-21 23:29:49','2026-11-22 22:22:39','/images/logo/club_logo_id5.jpg'),(6,'Korean Club',4,'Discover Korean language, culture, food, films, and new friendships.','2026-11-21 23:29:49','2026-11-22 22:22:39','/images/logo/club_logo_id6.jpg'),(9,'Chess Club',5,'Help students learn and practise chess.','2026-12-08 15:12:47','2026-12-08 15:12:47','/images/logo/placeholder-club.png'),(10,'test342',11,'hello world','2026-12-08 16:41:39','2026-12-08 16:41:39','/images/logo/placeholder-club.png');
/*!40000 ALTER TABLE `clubs` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Dumping data for table `event_registrations`
--

LOCK TABLES `event_registrations` WRITE;
/*!40000 ALTER TABLE `event_registrations` DISABLE KEYS */;
/*!40000 ALTER TABLE `event_registrations` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Dumping data for table `events`
--

LOCK TABLES `events` WRITE;
/*!40000 ALTER TABLE `events` DISABLE KEYS */;
/*!40000 ALTER TABLE `events` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Dumping data for table `notifications`
--

LOCK TABLES `notifications` WRITE;
/*!40000 ALTER TABLE `notifications` DISABLE KEYS */;
INSERT INTO `notifications` (`id`, `user_id`, `title`, `message`, `type`, `is_read`, `created_at`, `event_id`) VALUES (1,2,'Club application approved','Your club, Chess Club, was successfully created and approved by the administrator!','request update',0,'2026-12-08 15:12:47',NULL),(2,4,'New club application','Jayce Talis applied to start test342.','new request',1,'2026-12-08 16:41:26',NULL),(3,3,'Club application approved','Your club, test342, was successfully created and approved by the administrator!','request update',1,'2026-12-08 16:41:39',NULL);
/*!40000 ALTER TABLE `notifications` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Dumping data for table `sessions`
--

LOCK TABLES `sessions` WRITE;
/*!40000 ALTER TABLE `sessions` DISABLE KEYS */;
/*!40000 ALTER TABLE `sessions` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Dumping data for table `user_preferences`
--

LOCK TABLES `user_preferences` WRITE;
/*!40000 ALTER TABLE `user_preferences` DISABLE KEYS */;
/*!40000 ALTER TABLE `user_preferences` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Dumping data for table `users`
--

LOCK TABLES `users` WRITE;
/*!40000 ALTER TABLE `users` DISABLE KEYS */;
INSERT INTO `users` (`id`, `username`, `first_name`, `last_name`, `site_role`, `profile_picture`, `email`, `password_hash`, `created_at`) VALUES (2,'potter','Harry','Potter','user',NULL,'potter@coventry.ac.uk','$2b$12$4LlQ6mUfZyRH.UUHOeiJAOEG04KLJofBrjc5Ni4pD3ktWEfy65ZHO','2026-12-08 15:07:39'),(3,'talis','Jayce','Talis','user',NULL,'talis@coventry.ac.uk','$2b$12$F2tCQekVzNZntBoWv0z2D.ZfPHyDSUvwton6GFr7nTiety7xZS1ei','2026-12-08 15:07:39'),(4,'stark','Tony','Stark','admin',NULL,'stark@coventry.ac.uk','$2b$12$CA4ozjwrijZlDmoos7gHLO5VhhrvTW5mpTqB8C8.FBlGdN2CyJ.d.','2026-12-08 15:07:39');
/*!40000 ALTER TABLE `users` ENABLE KEYS */;
UNLOCK TABLES;
/*!40103 SET TIME_ZONE=@OLD_TIME_ZONE */;

/*!40101 SET SQL_MODE=@OLD_SQL_MODE */;
/*!40014 SET FOREIGN_KEY_CHECKS=@OLD_FOREIGN_KEY_CHECKS */;
/*!40014 SET UNIQUE_CHECKS=@OLD_UNIQUE_CHECKS */;
/*!40101 SET CHARACTER_SET_CLIENT=@OLD_CHARACTER_SET_CLIENT */;
/*!40101 SET CHARACTER_SET_RESULTS=@OLD_CHARACTER_SET_RESULTS */;
/*!40101 SET COLLATION_CONNECTION=@OLD_COLLATION_CONNECTION */;
/*!40111 SET SQL_NOTES=@OLD_SQL_NOTES */;

-- Dump completed on 2026-12-08 20:21:34
