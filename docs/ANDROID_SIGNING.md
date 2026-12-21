# Android release signing

How the Android release bundle (`.aab`) is signed, how to set up a new machine, and how
to hand the key over to another developer or the app owner.

## The upload key and Play App Signing

The app uses **Play App Signing**. Google keeps the **app signing key** and signs the
APKs that users install. We keep only the **upload key**: it signs the `.aab` we upload,
so Play Console knows the upload came from us.

- If the upload key is lost or leaked, the app is not lost. The account owner asks for a
  new one in Play Console: the app → **App integrity** → **App signing** → **Request
  upload key reset**, with the certificate of a newly generated key.
- The upload key certificate is on the same page, under **Upload key certificate**, with
  its SHA-1 and SHA-256 fingerprints. The **App signing key certificate** next to it is
  Google's key.

Check a keystore's fingerprint locally (it asks for the store password):

```bash
keytool -list -v -keystore /path/to/upload-keystore.jks -alias upload
```

Check which certificate signed a bundle:

```bash
keytool -printcert -jarfile android/app/build/outputs/bundle/release/app-release.aab
```

The SHA-1 must match the **Upload key certificate** in Play Console.

## How the build uses the key

`android/app/release-signing.gradle` looks for `android/keystore.properties`:

- **No file** (CI, any machine without the key): `./gradlew bundleRelease` builds an
  unsigned `.aab`, as before. Debug builds are not affected.
- **File present**: release builds are signed with the key it names. The file holds only
  the keystore path and the key alias. The passwords come from two environment
  variables, `CANDLELIT_UPLOAD_STORE_PASSWORD` and `CANDLELIT_UPLOAD_KEY_PASSWORD`, so
  they are never written to disk in plain text.
- **File present but something missing** (the keystore file, `keyAlias`, or a password
  variable): debug builds and Android Studio sync still work; a release build stops at
  its first task with a message such as
  `Release signing is not set up: missing the environment variable CANDLELIT_UPLOAD_KEY_PASSWORD.`
  The message names what is missing and never prints a value.

`keystore.properties`, `*.jks` and `*.keystore` are git-ignored.

## One-time setup on a new machine

1. Get the keystore file, the key alias and the password (see "Handover" below).
2. Put the keystore **outside the repository**, for example
   `~/Keys/candlelit/upload-keystore.jks`, readable only by you:
   `chmod 600 ~/Keys/candlelit/upload-keystore.jks`.
3. Create the config from the example and set the absolute path and the alias:

   ```bash
   cp android/keystore.properties.example android/keystore.properties
   ```

   ```properties
   storeFile=/Users/<you>/Keys/candlelit/upload-keystore.jks
   keyAlias=upload
   ```

   Use a full path; `~` is not expanded. A relative path is read from the `android/`
   folder.

4. Store the two passwords in the macOS Keychain. Each command asks for the password,
   so it does not end up in the shell history:

   ```bash
   security add-generic-password -a "$USER" -s candlelit-upload-store-password -w
   security add-generic-password -a "$USER" -s candlelit-upload-key-password -w
   ```

   A keystore made by a current `keytool` (PKCS12) has one password for the store and the
   key; then both entries hold the same value. Reading the passwords from a password
   manager CLI instead of the Keychain works the same way, as long as it fills the two
   variables.

## Building a signed bundle

From the repository root:

```bash
bun run build:native
bunx cap sync android
cd android
export JAVA_HOME="/Applications/Android Studio.app/Contents/jbr/Contents/Home"
export CANDLELIT_UPLOAD_STORE_PASSWORD="$(security find-generic-password -a "$USER" -s candlelit-upload-store-password -w)"
export CANDLELIT_UPLOAD_KEY_PASSWORD="$(security find-generic-password -a "$USER" -s candlelit-upload-key-password -w)"
./gradlew bundleRelease
```

`build:native` reads `.env.native.local` (see `NATIVE_APP_SETUP.md`). The bundle lands in
`android/app/build/outputs/bundle/release/app-release.aab`.

Verify it before uploading:

```bash
"$JAVA_HOME/bin/jarsigner" -verify app/build/outputs/bundle/release/app-release.aab
"$JAVA_HOME/bin/keytool" -printcert -jarfile app/build/outputs/bundle/release/app-release.aab
```

`jarsigner` must say `jar verified.` (its warnings about a self-signed certificate and
`JarInputStream` are normal for an upload key and a bundle), and the SHA-1 must match the
upload certificate in Play Console. Then upload the `.aab` in Play Console, to a testing
track first.

Every upload needs a higher `versionCode` than any bundle uploaded before; raise
`versionName` for every public release. Both are in `defaultConfig` in
`android/app/build.gradle`.

Build signed bundles from the terminal. Android Studio started from the Dock does not see
the variables, so with `keystore.properties` present its release builds stop with the
message above.

## Manual signing (fallback)

Without `keystore.properties`, `./gradlew bundleRelease` gives an unsigned bundle, which
can be signed by hand. From `android/`, `jarsigner` asks for the passwords and signs the
file in place:

```bash
"$JAVA_HOME/bin/jarsigner" -sigalg SHA256withRSA -digestalg SHA-256 \
  -keystore /path/to/upload-keystore.jks \
  app/build/outputs/bundle/release/app-release.aab upload
```

Then verify it as above.

## Handover to another developer or the owner

- Hand over the keystore file, the key alias and the password through a password manager
  share (a shared vault or item with the keystore attached), or as a password-protected
  archive with the password sent separately, by another channel. Never the keystore and
  its password together in one message, and never in the repository. The upload key is
  PKCS12, so one password opens the store and the key.
- The receiver also needs a Play Console user with release rights for this app (the
  account owner invites them under **Users and permissions**). The key alone cannot
  publish anything.
- When a developer who had the key leaves, remove their Play Console access and consider
  an upload key reset (see above). After a reset, add the new SHA-1 to the Android OAuth
  client in Google Cloud (`NATIVE_APP_SETUP.md`, "Google and Apple sign-in") and share the
  new key the same way.

Never in the repository: the keystore file, `keystore.properties`, the passwords, or any
script or note that contains them.
