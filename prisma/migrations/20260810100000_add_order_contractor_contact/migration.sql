ALTER TABLE "order_contractors"
    ADD COLUMN "email" TEXT,
    ADD COLUMN "phone" TEXT;

UPDATE "order_contractors"
SET "phone" = '+48 22 543 38 07',
    "email" = 'marcin.milkowski@polcar.com'
WHERE "name" = 'Polcar';

UPDATE "order_contractors"
SET "phone" = '22 714 10 20',
    "email" = 'ic.czf@intercars.eu'
WHERE "name" = 'Intercars Czosnów';

UPDATE "order_contractors"
SET "phone" = '227141710',
    "email" = 'sekretariat@intercars.eu'
WHERE "name" = 'Intercars Rumunia';

UPDATE "order_contractors"
SET "phone" = '+48 32 290 13 50',
    "email" = 'ic.sos@intercars.eu'
WHERE "name" = 'Intercars Sosnowiec';

UPDATE "order_contractors"
SET "phone" = '227141710',
    "email" = 'sekretariat@intercars.eu'
WHERE "name" = 'Intercars Swobodnia';

UPDATE "order_contractors"
SET "phone" = '889973359',
    "email" = 'apartsgroup@gmail.com'
WHERE "name" = 'EasyParts';

UPDATE "order_contractors"
SET "phone" = '+420 274 021 131',
    "email" = 'boricky@aci.cz'
WHERE "name" = 'ACI-Auto';

UPDATE "order_contractors"
SET "phone" = '881 469 120'
WHERE "name" = 'EBH';

UPDATE "order_contractors"
SET "phone" = '07754 625 790',
    "email" = 'phil@centralpanels.co.uk'
WHERE "name" = 'CentralPanels';

UPDATE "order_contractors"
SET "phone" = '508114141'
WHERE "name" = 'G-13';

UPDATE "order_contractors"
SET "phone" = '178731767'
WHERE "name" = 'Shodi';

UPDATE "order_contractors"
SET "phone" = '178731767'
WHERE "name" = '4Cars';

UPDATE "order_contractors"
SET "phone" = '881965583'
WHERE "name" = 'Tescar';

UPDATE "order_contractors"
SET "phone" = '+370 61 024711',
    "email" = 'uabremparta@gmail.com'
WHERE "name" = 'Remparta';

UPDATE "order_contractors"
SET "phone" = '+45 9647 7102',
    "email" = 'purchase@klokkerholm.com'
WHERE "name" = 'Klokkerholm';

UPDATE "order_contractors"
SET "phone" = '884 303 700'
WHERE "name" = 'SHIPMAN';

UPDATE "order_contractors"
SET "phone" = '60179915'
WHERE "name" = 'AUTO_MIX';

UPDATE "order_contractors"
SET "phone" = '507-304-534'
WHERE "name" = 'MG-MOTO';
