# Intuition Lab notifications

On the original Mac, with the current main checkout and GitHub CLI authenticated as the owner, run:

    python3 scripts/enable_cloud_push.py

The script checks the key pairs against web/push.json, takes a baseline of all public IDs, sends the existing VAPID pair, inbox pair and subscriptions to the LAB_PUSH repository Actions secret via stdin, then requests a test push. Wait for the test before typing yes. That creates the ignored .lab-state/cloud-push.enabled marker to suppress duplicate local public guide notifications and inbox processing. Keep the original files private and backed up. Never paste them into issues or chat.

Guide notifications runs after successful Publish website deployments. It checks both the live index and record before notifying, including promotions from drafts. Only public guide IDs are saved to announced.json on the lab-push-state branch. Rerun the workflow without test mode to retry after a failure. If delivery succeeded but recording progress failed, a retry can duplicate an alert.

New devices still use Notify me of new guides in the installed app. Complete the GitHub issue from the owner account. Keep its label and encrypted body after closure so fresh runners can load the subscription. If the initial device subscription expires, enrol again from the app. A test checks delivery to at least one device. Repository administrators should restrict workflow edits to trusted maintainers.

For rollback disable Guide notifications, delete LAB_PUSH in repository Actions secrets, and remove the local cloud-push.enabled marker. Re-enrol devices added after migration on the local sender. No key rotation is needed for rollback.
