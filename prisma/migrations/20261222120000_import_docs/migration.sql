-- CreateTable
CREATE TABLE `ImportDoc` (
    `id` VARCHAR(191) NOT NULL,
    `userId` VARCHAR(191) NOT NULL,
    `kind` ENUM('PAYSLIP', 'CONTRACT', 'UNKNOWN') NOT NULL,
    `fileName` VARCHAR(200) NOT NULL,
    `payslipId` VARCHAR(191) NULL,
    `dataEnc` TEXT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    UNIQUE INDEX `ImportDoc_payslipId_key`(`payslipId`),
    INDEX `ImportDoc_userId_idx`(`userId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `ImportDoc` ADD CONSTRAINT `ImportDoc_userId_fkey` FOREIGN KEY (`userId`) REFERENCES `User`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `ImportDoc` ADD CONSTRAINT `ImportDoc_payslipId_fkey` FOREIGN KEY (`payslipId`) REFERENCES `Payslip`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

