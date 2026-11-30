-- Opérations appliquées le 30/11/2026 après la levée du 402 (confirmée à 03:01 UTC).
-- 1) Fonction edge send-order-whatsapp-notification : v28 → v29 (verify_jwt=false), bundle identique
--    à send-order-whatsapp-notification-v29-essai (ezbr ff0f065f…). Retour : redéployer
--    prototypes/whatsapp-wasender-v29/v28-production/index.ts (verify_jwt=true).
-- 2) tr_20261130_whatsapp_file_attente_planifiee : cron « tr-whatsapp-file-attente » (*/2, conditionnel).
--    Retour : select cron.unschedule('tr-whatsapp-file-attente');
-- 3) tr_20261130_service_role_delai_30s :
alter role service_role set statement_timeout = '30s';
notify pgrst, 'reload config';
--    Retour : alter role service_role reset statement_timeout; notify pgrst, 'reload config';
-- 4) Migration des images (tr-migrer-images v2, mode execution, lots de 1 à 3) : 48/48 migrées,
--    48 sauvegardes (tr_media_migration_backup, SHA-256 + original privé dans restaurant-media-originaux).
--    53,6 Mo → 4,3 Mo ; ligne restaurant moyenne 1 092 → 2 Ko. Retour : tr-migrer-images mode « retour ».
