# Apple App Store — Privacy Nutrition Label Reference

This is for internal use in completing the App Store Connect privacy questionnaire. It was moved out of content/privacy.txt (which is rendered whole on the public /privacy page) and is not rendered anywhere on the site.

Data Used to Track You: None

Data Linked to You:
- Contact Info — Name, Email Address
- Location — Precise Location (foreground only)
- Photos or Videos — Photos (user-uploaded)
- User Content — Messages (Group Hang chat), Other User Content (vibe status, Fit Check, Heading Home / Home Safe, Instagram handle, shareable invite tokens)
- Identifiers — Sign-in provider user ID, Firebase Cloud Messaging device token, Airbridge device install identifier

Data Not Linked to You:
- Diagnostics — Crash Data, Performance Data

Third-Party SDKs and Service Providers (declare in App Store Connect):
- Google Sign-In (authentication)
- Sign in with Apple (authentication, Apple-native — typically excluded from third-party SDK list)
- Firebase Cloud Messaging (push notifications)
- Google Maps SDK via react-native-maps (map tile rendering)
- Airbridge (deep-link attribution)
- MongoDB Atlas (data processor)
- Neo4j Aura (data processor)
- Google Cloud Run, Cloud Storage, Cloud Logging, Cloud Monitoring, Cloud Trace, Cloud Scheduler (data processors)
- Vercel (web hosting for jortsapp.com)
