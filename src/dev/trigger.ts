import { getItemSync, setItemSync } from '@/store/storage';
import { runDevCommand } from './commands';

/**
 * Development builds only. Editing this object makes Fast Refresh re-run the module, which runs
 * the command once (tracked by `id`) — a way to script simulator checks without tapping.
 */
const DEV_TRIGGER = { id: '', cmd: '', path: '' };

if (__DEV__ && DEV_TRIGGER.id && getItemSync('dev:last-trigger') !== DEV_TRIGGER.id) {
  setItemSync('dev:last-trigger', DEV_TRIGGER.id);
  setTimeout(() => runDevCommand(DEV_TRIGGER.cmd, DEV_TRIGGER.path || undefined), 400);
}
