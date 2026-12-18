-- Pyser database dump
-- Generated for copyright submission

SET NAMES utf8mb4;

DROP TABLE IF EXISTS `users`;
CREATE TABLE `users` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `unionId` varchar(255) COLLATE utf8mb4_unicode_ci NOT NULL,
  `name` varchar(255) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `email` varchar(320) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `avatar` text COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `role` enum('user','admin') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'user',
  `platformRole` enum('student','teacher','manager') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'student',
  `age` int DEFAULT NULL,
  `grade` varchar(60) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `school` varchar(255) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `points` int NOT NULL DEFAULT '0',
  `character` varchar(60) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'basic',
  `createdAt` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updatedAt` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `lastSignInAt` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `passwordHash` varchar(255) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  PRIMARY KEY (`id`) /*T![clustered_index] CLUSTERED */
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci AUTO_INCREMENT=2030001;

INSERT INTO `users` (`id`, `unionId`, `name`, `email`, `avatar`, `role`, `platformRole`, `age`, `grade`, `school`, `points`, `character`, `createdAt`, `updatedAt`, `lastSignInAt`, `passwordHash`) VALUES
(1, 'email:nukhansh99@gmail.com', 'Шапих Нұрмұхаммед', 'nukhansh99@gmail.com', NULL, 'admin', 'student', NULL, NULL, NULL, 0, 'basic', '2026-12-05 20:31:59', '2026-12-05 23:03:28', '2026-12-05 23:03:28', 'scrypt:5a19539629aadb04335db17ec5f6517e:7575aa72046116cfeaef5c2a8aac8740d72e20148e546333e35aaaff6373390deb2d74ade1d9445dd364728a34b753d8102d2f9c1f156db3881302771bb463dd'),
(2, 'email:lolkek90_90@mail.ru', 'Орынбасар Аян', 'lolkek90_90@mail.ru', NULL, 'user', 'student', NULL, NULL, NULL, 0, 'cap-mint', '2026-12-05 20:32:00', '2026-12-05 21:14:57', '2026-12-05 21:14:57', 'scrypt:1928da1621def9fad5d1b25c13eed766:8bfe5f5e4e4604f6b06817e2f7e90ae475eec0e0ddfbdd1fb6b3e24a56705a499f60ec0172062d174c0c62c255e410a0547bbe2ef1ea81f05d4b3e64c93b935c'),
(6, 'email:nukan90_90@mail.ru', 'Nur sh', 'nukan90_90@mail.ru', NULL, 'user', 'student', 19, '2 course', 'KazNPU', 15, 'basic', '2026-12-05 21:33:31', '2026-12-05 22:48:11', '2026-12-05 22:47:12', 'scrypt:3d341c63f04834f4bbde17feea2ac20f:880707f454f8796d4b3e6b1273447b54201f0c7b08014bd88d5cf50fe7235f55fa6bffbfa50720e19e8642bcf772fb37842ae2c524b9d8a7e5651969a457f48e'),
(22, 'email:nike@gmail.com', 'Индира Салгожа', 'nike@gmail.com', NULL, 'user', 'teacher', 51, '', 'KazNPU', 0, 'basic', '2026-12-05 22:22:28', '2026-12-05 22:29:36', '2026-12-05 22:29:36', 'scrypt:141d0bd2b0852193841fb04ccd764834:b7188317bfe1b905ced83009fcd85cbab08778a6c1ea952512e79e60f99039047462eed2a28711956e8a0fe7aba5dceeaa683e500c550d2b0a3b3dbc14bc3b93'),
(23, 'email:uko@nuka.com', 'Руководитель', 'uko@nuka.com', NULL, 'user', 'manager', NULL, NULL, NULL, 0, 'basic', '2026-12-05 22:41:51', '2026-12-05 22:45:54', '2026-12-05 22:45:54', 'scrypt:b5ca1ffca36538e667e7ce291675e200:168e745b74312708e0cdf5502f4195707d7c05aa57346f5d40dfee02309d8ae6063fe29c1d086a8d288e6070237a4c27b8197fea500b716572e7daa45a56665b');

DROP TABLE IF EXISTS `submissions`;
CREATE TABLE `submissions` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `userId` bigint unsigned NOT NULL,
  `taskId` int NOT NULL,
  `code` text COLLATE utf8mb4_unicode_ci NOT NULL,
  `passed` tinyint(1) NOT NULL,
  `pointsAwarded` int NOT NULL DEFAULT '0',
  `issueCount` int NOT NULL DEFAULT '0',
  `createdAt` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`) /*T![clustered_index] CLUSTERED */
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci AUTO_INCREMENT=30001;

INSERT INTO `submissions` (`id`, `userId`, `taskId`, `code`, `passed`, `pointsAwarded`, `issueCount`, `createdAt`) VALUES
(3, 2, 1, 'def read_distance(data):
    return data.get("distance", 0)', 1, 5, 0, '2026-12-05 20:45:31'),
(4, 2, 1, 'def read_distance(data):
    return data.get("distance", 0)', 1, 0, 0, '2026-12-05 20:45:37'),
(5, 2, 2, 'def should_stop(data):
    if data < 15:
        return True
    return False', 1, 5, 0, '2026-12-05 20:45:47'),
(6, 2, 3, 'def motor_power(data):
    if data < 0:
        return 0
    if data > 100:
        return 100
    return data', 1, 5, 0, '2026-12-05 20:45:50'),
(7, 2, 4, 'def turn_left(data):
    return -90', 1, 5, 0, '2026-12-05 20:45:51'),
(8, 2, 5, 'def turn_right(data):
    return 90', 1, 5, 0, '2026-12-05 20:45:56'),
(9, 2, 6, 'def is_dark(data):
    if data < 30:
        return True
    return False', 1, 5, 0, '2026-12-05 20:49:53'),
(10, 2, 6, 'def is_dark(data):
    if data < 30:
        return True
    return False', 1, 5, 0, '2026-12-05 20:49:53'),
(11, 2, 1, 'def read_distance(sensor):
    return sensor.distance
', 1, 0, 0, '2026-12-05 21:09:47'),
(12, 2, 7, 'def battery_status(charge):
    if charge < 20:
        return "low"
    return "ok"
', 1, 5, 0, '2026-12-05 21:09:49'),
(13, 2, 8, 'def sound_alert(level, limit=80):
    if level > limit:
        return "alert"
    return "ok"
', 1, 5, 0, '2026-12-05 21:09:50'),
(14, 2, 9, 'def is_pressed(value):
    return value == 1
', 1, 5, 0, '2026-12-05 21:09:51'),
(15, 2, 10, 'def lost_line(left, right):
    return left == 0 and right == 0
', 1, 5, 0, '2026-12-05 21:09:52'),
(16, 2, 11, 'def safe_speed(speed, distance):
    if distance < 30:
        return speed / 2
    return speed
', 1, 5, 0, '2026-12-05 21:09:53'),
(17, 2, 12, 'def is_overheated(temperature):
    if temperature > 70:
        return True
    return False
', 1, 5, 0, '2026-12-05 21:09:55'),
(18, 1, 1, 'def read_distance(data):
    # Робот логикасын осы жерде жазыңыз
    # Шешіміңізді return арқылы қайтарыңыз
    pass
', 0, 0, 2, '2026-12-05 21:27:44'),
(19, 6, 1, 'def read_distance(data):
    # Егер датчик дерегі сөздік түрінде келсе (мысалы: {"distance": 25})
    if isinstance(data, dict):
        distance = data.get("distance")
    else:
        distance = data

    # Қашықтық мәнін тексеру және робот шешімін қайтару
    if distance is None:
        return "Дерек жоқ: тоқтау"
    if distance < 20:
        return "Кедергі жақын: тоқтау"
    elif distance < 50:
        return "Кедергі орташа қашықтықта: баяулау"
    else:
        return "Жол ашық: алға жүру"', 1, 5, 0, '2026-12-05 21:34:13'),
(20, 6, 2, 'def should_stop(data):
    # Егер дерек сөздік түрінде келсе, "distance" мәнін аламыз
    if isinstance(data, dict):
        distance = data.get("distance")
    else:
        distance = data

    # Қашықтық 15 см-ден аз болса True, әйтпесе False қайтарады
    if distance is not None and distance < 15:
        return True
    else:
        return False', 1, 5, 0, '2026-12-05 21:34:46'),
(21, 6, 3, 'def motor_power(data):
    # Егер дерек сөздік түрінде келсе, "speed" немесе "power" мәнін аламыз
    if isinstance(data, dict):
        speed = data.get("speed", data.get("power"))
    else:
        speed = data

    # Мән жоқ болса, моторды тоқтатамыз (0)
    if speed is None:
        return 0

    # Жылдамдықты [0, 100] аралығында шектеу
    if speed < 0:
        return 0
    elif speed > 100:
        return 100
    else:
        return speed', 1, 5, 0, '2026-12-05 22:48:11'),
(22, 6, 3, 'def motor_power(data):
    # Егер дерек сөздік түрінде келсе, "speed" немесе "power" мәнін аламыз
    if isinstance(data, dict):
        speed = data.get("speed", data.get("power"))
    else:
        speed = data

    # Мән жоқ болса, моторды тоқтатамыз (0)
    if speed is None:
        return 0

    # Жылдамдықты [0, 100] аралығында шектеу
    if speed < 0:
        return 0
    elif speed > 100:
', 0, 0, 2, '2026-12-05 22:48:30'),
(23, 6, 3, 'def motor_power(data):
    # Егер дерек сөздік түрінде келсе, "speed" немесе "power" мәнін аламыз
    if isinstance(data, dict):
        speed = data.get("speed", data.get("power"))
    else:
        speed = data

    # Мән жоқ болса, моторды тоқтатамыз (0)
    if speed is None:
        return 0

    # Жылдамдықты [0, 100] аралығында шектеу
    if speed < 0:
        return 0
    elif speed > 100:
        return 100
    else:
        return speed', 1, 0, 0, '2026-12-05 22:48:50');

DROP TABLE IF EXISTS `purchases`;
CREATE TABLE `purchases` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `userId` bigint unsigned NOT NULL,
  `itemId` varchar(60) COLLATE utf8mb4_unicode_ci NOT NULL,
  `createdAt` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`) /*T![clustered_index] CLUSTERED */
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci AUTO_INCREMENT=30001;

INSERT INTO `purchases` (`id`, `userId`, `itemId`, `createdAt`) VALUES
(1, 2, 'hair', '2026-12-05 20:46:10'),
(2, 2, 'cap-mint', '2026-12-05 21:09:56');

DROP TABLE IF EXISTS `supportMessages`;
CREATE TABLE `supportMessages` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `userId` bigint unsigned NOT NULL,
  `body` text COLLATE utf8mb4_unicode_ci NOT NULL,
  `fromSupport` tinyint(1) NOT NULL DEFAULT '0',
  `createdAt` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`) /*T![clustered_index] CLUSTERED */
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

DROP TABLE IF EXISTS `rooms`;
CREATE TABLE `rooms` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `code` varchar(16) COLLATE utf8mb4_unicode_ci NOT NULL,
  `name` varchar(255) COLLATE utf8mb4_unicode_ci NOT NULL,
  `description` text COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `teacherId` bigint unsigned NOT NULL,
  `archived` tinyint(1) NOT NULL DEFAULT '0',
  `createdAt` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`) /*T![clustered_index] CLUSTERED */,
  UNIQUE KEY `rooms_code_unique` (`code`),
  UNIQUE KEY `id` (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci AUTO_INCREMENT=30001;

INSERT INTO `rooms` (`id`, `code`, `name`, `description`, `teacherId`, `archived`, `createdAt`) VALUES
(3, 'VLCXLT', 'Бағалау', NULL, 22, 0, '2026-12-05 22:23:23');

DROP TABLE IF EXISTS `roomTasks`;
CREATE TABLE `roomTasks` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `roomId` bigint unsigned NOT NULL,
  `title` varchar(255) COLLATE utf8mb4_unicode_ci NOT NULL,
  `description` text COLLATE utf8mb4_unicode_ci NOT NULL,
  `starterCode` text COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `points` int NOT NULL DEFAULT '10',
  `createdAt` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`) /*T![clustered_index] CLUSTERED */,
  UNIQUE KEY `id` (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci AUTO_INCREMENT=30001;

DROP TABLE IF EXISTS `roomMembers`;
CREATE TABLE `roomMembers` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `roomId` bigint unsigned NOT NULL,
  `userId` bigint unsigned NOT NULL,
  `createdAt` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`) /*T![clustered_index] CLUSTERED */,
  UNIQUE KEY `roomMembers_member_unique` (`roomId`,`userId`),
  UNIQUE KEY `id` (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci AUTO_INCREMENT=30001;

INSERT INTO `roomMembers` (`id`, `roomId`, `userId`, `createdAt`) VALUES
(2, 3, 6, '2026-12-05 22:29:10');

DROP TABLE IF EXISTS `roomSubmissions`;
CREATE TABLE `roomSubmissions` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `roomTaskId` bigint unsigned NOT NULL,
  `userId` bigint unsigned NOT NULL,
  `code` text COLLATE utf8mb4_unicode_ci NOT NULL,
  `passed` tinyint(1) NOT NULL DEFAULT '0',
  `feedback` text COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `issueCount` int NOT NULL DEFAULT '0',
  `pointsAwarded` int NOT NULL DEFAULT '0',
  `createdAt` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`) /*T![clustered_index] CLUSTERED */,
  UNIQUE KEY `id` (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci AUTO_INCREMENT=30001;

DROP TABLE IF EXISTS `staffMessages`;
CREATE TABLE `staffMessages` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `senderId` bigint unsigned NOT NULL,
  `recipientId` bigint unsigned NOT NULL,
  `body` text COLLATE utf8mb4_unicode_ci NOT NULL,
  `read` tinyint(1) NOT NULL DEFAULT '0',
  `createdAt` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`) /*T![clustered_index] CLUSTERED */,
  UNIQUE KEY `id` (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci AUTO_INCREMENT=60001;

INSERT INTO `staffMessages` (`id`, `senderId`, `recipientId`, `body`, `read`, `createdAt`) VALUES
(30001, 1, 23, 'Саламатсызба кім ьұл', 0, '2026-12-05 23:03:52');

