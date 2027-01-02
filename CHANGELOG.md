# [0.159.0](https://github.com/Bomret/superdev/compare/v0.158.0...v0.159.0) (2027-01-02)


### Bug Fixes

* **document:** name the staged pages an audit leaves out ([c7400ee](https://github.com/Bomret/superdev/commit/c7400ee505c6168147f442d3926c697992dbe3d3))
* **implement-lock-holder:** keep the session in the run lock when implement or a conducted review starts ([2480c16](https://github.com/Bomret/superdev/commit/2480c16bdfbb6a3a0214b1cfd45f4c4af269d06f)), closes [#1291](https://github.com/Bomret/superdev/issues/1291)
* **lite-slice-close:** close merged slices in a lite run and name the knowledge-base read at first use ([15ac1dd](https://github.com/Bomret/superdev/commit/15ac1dd1fff53e2b3f493062b9a5bd6b2c869ade)), closes [#1294](https://github.com/Bomret/superdev/issues/1294)
* **setup-recheck-push:** make the configuration re-check, its push offer, and the missing test command clear ([ae454d1](https://github.com/Bomret/superdev/commit/ae454d1e34f95d81b3cbad97915ede946cfee1fc)), closes [#1306](https://github.com/Bomret/superdev/issues/1306)


### Features

* **judged-tier:** judge the execution tier by size and risk and record it ([c07d65e](https://github.com/Bomret/superdev/commit/c07d65e32b055789d3c20f70307b5d6012100ef6)), closes [#1298](https://github.com/Bomret/superdev/issues/1298) [#1300](https://github.com/Bomret/superdev/issues/1300) [#1303](https://github.com/Bomret/superdev/issues/1303) [#1299](https://github.com/Bomret/superdev/issues/1299) [#1301](https://github.com/Bomret/superdev/issues/1301) [#1302](https://github.com/Bomret/superdev/issues/1302)
* **open-sketch-from-pane:** open a design sketch with a press on its row ([e1170ec](https://github.com/Bomret/superdev/commit/e1170ec61eb83174879d45c09deae3241b00381a)), closes [#1308](https://github.com/Bomret/superdev/issues/1308)

# [0.158.0](https://github.com/Bomret/superdev/compare/v0.157.1...v0.158.0) (2027-01-02)


### Bug Fixes

* **status-between-steps:** show a run between two steps as running ([#1281](https://github.com/Bomret/superdev/issues/1281)) ([439670d](https://github.com/Bomret/superdev/commit/439670d598afc04b2996acdaa43d436c73e90629))


### Features

* **named-artifact-criteria:** pin a match with a named artifact and word destructive criteria safely ([e1c3cb3](https://github.com/Bomret/superdev/commit/e1c3cb386b02884e26b1bb69a4238503f3877a58)), closes [#1278](https://github.com/Bomret/superdev/issues/1278)
* **tighten-docs:** make docs clearer where a run finds a named defect ([#1286](https://github.com/Bomret/superdev/issues/1286)) ([da73fef](https://github.com/Bomret/superdev/commit/da73fefb826501dc02ec1504694e43bc942d2d85)), closes [#1282](https://github.com/Bomret/superdev/issues/1282) [#1283](https://github.com/Bomret/superdev/issues/1283) [#1284](https://github.com/Bomret/superdev/issues/1284)

## [0.157.1](https://github.com/Bomret/superdev/compare/v0.157.0...v0.157.1) (2027-01-01)


### Bug Fixes

* **kb-card-by-scope:** group pending knowledge-base pages by scope in the superdev-view pane ([7217cf1](https://github.com/Bomret/superdev/commit/7217cf147cdad3902a0428b27469ade40ef50968)), closes [#1270](https://github.com/Bomret/superdev/issues/1270)
* **lone-pick-card:** ask a pick list with one item as two options on a card ([#1274](https://github.com/Bomret/superdev/issues/1274)) ([6d89b9b](https://github.com/Bomret/superdev/commit/6d89b9b4a63583ba637f6ab036a06e230bc095a6))
* **unproven-removals:** keep code and claims a pass cannot prove wrong ([b7feb74](https://github.com/Bomret/superdev/commit/b7feb74390b08acbbab3ff166c5fd24748d57425)), closes [#1272](https://github.com/Bomret/superdev/issues/1272)

# [0.157.0](https://github.com/Bomret/superdev/compare/v0.156.0...v0.157.0) (2027-01-01)


### Bug Fixes

* **forgejo:** read code-host listings until an empty page ([#1265](https://github.com/Bomret/superdev/issues/1265)) ([b60c9b3](https://github.com/Bomret/superdev/commit/b60c9b32bcb3537cf91936e96a363a394f648a75)), closes [#884](https://github.com/Bomret/superdev/issues/884)
* **reproduction-per-defect:** give each defect of a fix feature its own reproduction ([16dea43](https://github.com/Bomret/superdev/commit/16dea43af8b136ace3e03155e0aa272492b44b6a)), closes [#1266](https://github.com/Bomret/superdev/issues/1266)
* **status:** hide the degraded notes of a closed run ([#1269](https://github.com/Bomret/superdev/issues/1269)) ([cbf1540](https://github.com/Bomret/superdev/commit/cbf15400ab39399be1f0f977dc6cd58ce7509f87))


### Features

* **setup:** name the citations of a section a re-run offers to delete ([#1267](https://github.com/Bomret/superdev/issues/1267)) ([20b4a3d](https://github.com/Bomret/superdev/commit/20b4a3df4a03ec4c7537651209713d7f2477335d)), closes [#1123](https://github.com/Bomret/superdev/issues/1123)

# [0.156.0](https://github.com/Bomret/superdev/compare/v0.155.0...v0.156.0) (2027-01-01)


### Bug Fixes

* **status:** list every untriaged item ([dfc35de](https://github.com/Bomret/superdev/commit/dfc35de9a0562046b45625e2e7be0bc7081fd266))


### Features

* **setup:** ask for a sibling's missing checkout path on a re-run ([6e13469](https://github.com/Bomret/superdev/commit/6e13469baece5edc6d67e2f0557cb937d6e85fa6)), closes [#798](https://github.com/Bomret/superdev/issues/798) [#799](https://github.com/Bomret/superdev/issues/799)

# [0.155.0](https://github.com/Bomret/superdev/compare/v0.154.0...v0.155.0) (2027-01-01)


### Bug Fixes

* **inline-run:** say when an inline run's pull request opens ([91fb88d](https://github.com/Bomret/superdev/commit/91fb88d87d393104a5b75b40d4a01e9f35509fa7)), closes [#1252](https://github.com/Bomret/superdev/issues/1252)
* **status:** show why a run still owes a doc pass ([#1260](https://github.com/Bomret/superdev/issues/1260)) ([99d2e9e](https://github.com/Bomret/superdev/commit/99d2e9e13b26077b5e82d3dbd91006ecc25d4d6f))


### Features

* **inline-run:** close finished inline work through the chain ([#1252](https://github.com/Bomret/superdev/issues/1252)) ([af5e8ea](https://github.com/Bomret/superdev/commit/af5e8eafb3c8831cf577d7f7dad43821bd66acbd))
* **small-change-review:** give a small change one review pass ([#1254](https://github.com/Bomret/superdev/issues/1254)) ([c6aa94b](https://github.com/Bomret/superdev/commit/c6aa94b1474d133bd99019ac2f98383befef1507)), closes [#1255](https://github.com/Bomret/superdev/issues/1255) [#1256](https://github.com/Bomret/superdev/issues/1256) [#1257](https://github.com/Bomret/superdev/issues/1257)

# [0.154.0](https://github.com/Bomret/superdev/compare/v0.153.1...v0.154.0) (2027-01-01)


### Features

* **jira-run-state:** carry each repository's run state on a Jira anchor ([e546f37](https://github.com/Bomret/superdev/commit/e546f371b7900d17cd98f1c338ff7d1b3fe7a20c)), closes [#1243](https://github.com/Bomret/superdev/issues/1243) [#1244](https://github.com/Bomret/superdev/issues/1244) [#1245](https://github.com/Bomret/superdev/issues/1245) [#1246](https://github.com/Bomret/superdev/issues/1246)

## [0.153.1](https://github.com/Bomret/superdev/compare/v0.153.0...v0.153.1) (2026-12-31)


### Bug Fixes

* **shipped-prose-citations:** define terms in shipped prose and drop unshipped citations ([a11b6ac](https://github.com/Bomret/superdev/commit/a11b6accd439a226246cbcf227e3be9b6288cef6)), closes [#1235](https://github.com/Bomret/superdev/issues/1235) [#1236](https://github.com/Bomret/superdev/issues/1236) [#1238](https://github.com/Bomret/superdev/issues/1238) [#1239](https://github.com/Bomret/superdev/issues/1239) [#1237](https://github.com/Bomret/superdev/issues/1237) [#1235](https://github.com/Bomret/superdev/issues/1235)

# [0.153.0](https://github.com/Bomret/superdev/compare/v0.152.0...v0.153.0) (2026-12-31)


### Bug Fixes

* **push:** read the credential word from git's own lines alone ([#1231](https://github.com/Bomret/superdev/issues/1231)) ([e32ad14](https://github.com/Bomret/superdev/commit/e32ad14362ab93603141096c51196dec31b52904)), closes [#715](https://github.com/Bomret/superdev/issues/715)
* **verify-ship-check-grace:** wait for a check that is not registered yet ([#1233](https://github.com/Bomret/superdev/issues/1233)) ([fd1e23c](https://github.com/Bomret/superdev/commit/fd1e23c73e79d71cfa054763531ecfae5b725e7d))


### Features

* **revise-running-plan:** revise the plan of a running feature ([#1175](https://github.com/Bomret/superdev/issues/1175)) ([f962024](https://github.com/Bomret/superdev/commit/f9620249b9e2ae57da3ed537657ac2083038b030)), closes [#1181](https://github.com/Bomret/superdev/issues/1181) [#1179](https://github.com/Bomret/superdev/issues/1179) [#1177](https://github.com/Bomret/superdev/issues/1177) [#1180](https://github.com/Bomret/superdev/issues/1180) [#1178](https://github.com/Bomret/superdev/issues/1178) [#1176](https://github.com/Bomret/superdev/issues/1176)
* **ship-close-gaps:** close the gaps between a finished feature and its wrap-up ([#1222](https://github.com/Bomret/superdev/issues/1222)) ([fc05b9f](https://github.com/Bomret/superdev/commit/fc05b9f91ada2f72b1541b44ee4eba4e773613cd)), closes [#1223](https://github.com/Bomret/superdev/issues/1223) [#1224](https://github.com/Bomret/superdev/issues/1224) [#1225](https://github.com/Bomret/superdev/issues/1225) [#1226](https://github.com/Bomret/superdev/issues/1226)

# [0.152.0](https://github.com/Bomret/superdev/compare/v0.151.0...v0.152.0) (2026-12-31)


### Bug Fixes

* **agents:** keep each agent's temporary files apart ([#1216](https://github.com/Bomret/superdev/issues/1216)) ([19cf54d](https://github.com/Bomret/superdev/commit/19cf54d0dce6693ac6e5b83b10a3d6a64cbfbfc9)), closes [#1194](https://github.com/Bomret/superdev/issues/1194)
* **base-prefix:** read a base with a remote's prefix the same way everywhere ([#1217](https://github.com/Bomret/superdev/issues/1217)) ([ad000ff](https://github.com/Bomret/superdev/commit/ad000ff240c04078a6732a8f2be34121bfecef98)), closes [#1191](https://github.com/Bomret/superdev/issues/1191)
* **handover:** print no push command for a branch that does not exist ([#1221](https://github.com/Bomret/superdev/issues/1221)) ([c968dc2](https://github.com/Bomret/superdev/commit/c968dc2ad429298847816b9fec5d0e770aa14cc2)), closes [#1218](https://github.com/Bomret/superdev/issues/1218)
* **references:** state the after-step pair and unresolved defects in full ([#1220](https://github.com/Bomret/superdev/issues/1220)) ([98edf2e](https://github.com/Bomret/superdev/commit/98edf2e7b08d71fe69094ea507ecfabdc5b8d9d6))


### Features

* **inline:** claim the issue inline work starts from ([#1219](https://github.com/Bomret/superdev/issues/1219)) ([010621f](https://github.com/Bomret/superdev/commit/010621f6f17ddcc52c598762d008d6fbb2e6b721))

# [0.151.0](https://github.com/Bomret/superdev/compare/v0.150.0...v0.151.0) (2026-12-30)


### Bug Fixes

* **git-spawn:** hide the console window of git calls on Windows ([#1211](https://github.com/Bomret/superdev/issues/1211)) ([c486827](https://github.com/Bomret/superdev/commit/c486827fb4c80183d8243554bc427309e133e51c))


### Features

* **reviews-that-end:** keep harmless findings from restarting a review ([#1210](https://github.com/Bomret/superdev/issues/1210)) ([2792ee9](https://github.com/Bomret/superdev/commit/2792ee9b76b812c1169f880c8b8530a1b942a816)), closes [#1199](https://github.com/Bomret/superdev/issues/1199) [#1205](https://github.com/Bomret/superdev/issues/1205) [#1204](https://github.com/Bomret/superdev/issues/1204) [#1209](https://github.com/Bomret/superdev/issues/1209) [#1200](https://github.com/Bomret/superdev/issues/1200) [#1202](https://github.com/Bomret/superdev/issues/1202) [#1201](https://github.com/Bomret/superdev/issues/1201) [#1206](https://github.com/Bomret/superdev/issues/1206) [#1207](https://github.com/Bomret/superdev/issues/1207) [#1203](https://github.com/Bomret/superdev/issues/1203) [#1208](https://github.com/Bomret/superdev/issues/1208) [#1199](https://github.com/Bomret/superdev/issues/1199) [#1199](https://github.com/Bomret/superdev/issues/1199)

# [0.150.0](https://github.com/Bomret/superdev/compare/v0.149.0...v0.150.0) (2026-12-30)


### Bug Fixes

* **dispatch-sizing:** name the model and the effort in every size note ([ac4ac18](https://github.com/Bomret/superdev/commit/ac4ac18e031b0a840e9fee9da579438ff49dea83))


### Features

* **branch-handover:** push a run's branches at every handover ([#1140](https://github.com/Bomret/superdev/issues/1140)) ([332975e](https://github.com/Bomret/superdev/commit/332975e69dfa31318da89362aadd8c5ab1e69f1f)), closes [#1148](https://github.com/Bomret/superdev/issues/1148) [#1145](https://github.com/Bomret/superdev/issues/1145) [#1149](https://github.com/Bomret/superdev/issues/1149) [#1149](https://github.com/Bomret/superdev/issues/1149) [#1149](https://github.com/Bomret/superdev/issues/1149) [#1149](https://github.com/Bomret/superdev/issues/1149) [#1149](https://github.com/Bomret/superdev/issues/1149) [#1142](https://github.com/Bomret/superdev/issues/1142) [#1142](https://github.com/Bomret/superdev/issues/1142) [#1142](https://github.com/Bomret/superdev/issues/1142) [#1141](https://github.com/Bomret/superdev/issues/1141) [#1144](https://github.com/Bomret/superdev/issues/1144) [#1143](https://github.com/Bomret/superdev/issues/1143) [#1146](https://github.com/Bomret/superdev/issues/1146) [#1147](https://github.com/Bomret/superdev/issues/1147) [#1168](https://github.com/Bomret/superdev/issues/1168) [#1149](https://github.com/Bomret/superdev/issues/1149) [#1170](https://github.com/Bomret/superdev/issues/1170) [#1149](https://github.com/Bomret/superdev/issues/1149)
* **jira-adf:** convert, tick, and sync Jira descriptions through scope.js ([cf68d0f](https://github.com/Bomret/superdev/commit/cf68d0f61cb28ee72cd2aa28558ede442f5bd03d)), closes [#1153](https://github.com/Bomret/superdev/issues/1153) [#1156](https://github.com/Bomret/superdev/issues/1156) [#1154](https://github.com/Bomret/superdev/issues/1154) [#1154](https://github.com/Bomret/superdev/issues/1154) [#1154](https://github.com/Bomret/superdev/issues/1154) [#1154](https://github.com/Bomret/superdev/issues/1154) [#1154](https://github.com/Bomret/superdev/issues/1154) [#1154](https://github.com/Bomret/superdev/issues/1154) [#1154](https://github.com/Bomret/superdev/issues/1154) [#1154](https://github.com/Bomret/superdev/issues/1154) [#1154](https://github.com/Bomret/superdev/issues/1154) [#1154](https://github.com/Bomret/superdev/issues/1154) [#1154](https://github.com/Bomret/superdev/issues/1154) [#1154](https://github.com/Bomret/superdev/issues/1154) [#1154](https://github.com/Bomret/superdev/issues/1154) [#1154](https://github.com/Bomret/superdev/issues/1154) [#1157](https://github.com/Bomret/superdev/issues/1157) [#1154](https://github.com/Bomret/superdev/issues/1154) [#1154](https://github.com/Bomret/superdev/issues/1154) [#1154](https://github.com/Bomret/superdev/issues/1154) [#1159](https://github.com/Bomret/superdev/issues/1159) [#1159](https://github.com/Bomret/superdev/issues/1159) [#1159](https://github.com/Bomret/superdev/issues/1159) [#1158](https://github.com/Bomret/superdev/issues/1158) [#1158](https://github.com/Bomret/superdev/issues/1158) [#1158](https://github.com/Bomret/superdev/issues/1158) [#1158](https://github.com/Bomret/superdev/issues/1158) [#1158](https://github.com/Bomret/superdev/issues/1158) [#1158](https://github.com/Bomret/superdev/issues/1158) [#1158](https://github.com/Bomret/superdev/issues/1158) [#1158](https://github.com/Bomret/superdev/issues/1158) [#1158](https://github.com/Bomret/superdev/issues/1158) [#1158](https://github.com/Bomret/superdev/issues/1158) [#1158](https://github.com/Bomret/superdev/issues/1158) [#1158](https://github.com/Bomret/superdev/issues/1158) [#1158](https://github.com/Bomret/superdev/issues/1158) [#1158](https://github.com/Bomret/superdev/issues/1158) [#1158](https://github.com/Bomret/superdev/issues/1158) [#1155](https://github.com/Bomret/superdev/issues/1155) [#1155](https://github.com/Bomret/superdev/issues/1155) [#1153](https://github.com/Bomret/superdev/issues/1153) [#1153](https://github.com/Bomret/superdev/issues/1153) [#1153](https://github.com/Bomret/superdev/issues/1153) [#1153](https://github.com/Bomret/superdev/issues/1153) [#1153](https://github.com/Bomret/superdev/issues/1153) [#1153](https://github.com/Bomret/superdev/issues/1153) [#1153](https://github.com/Bomret/superdev/issues/1153) [#1153](https://github.com/Bomret/superdev/issues/1153) [#1153](https://github.com/Bomret/superdev/issues/1153) [#1153](https://github.com/Bomret/superdev/issues/1153) [#1153](https://github.com/Bomret/superdev/issues/1153) [#1153](https://github.com/Bomret/superdev/issues/1153) [#1153](https://github.com/Bomret/superdev/issues/1153) [#1153](https://github.com/Bomret/superdev/issues/1153) [#1153](https://github.com/Bomret/superdev/issues/1153) [#1153](https://github.com/Bomret/superdev/issues/1153) [#1153](https://github.com/Bomret/superdev/issues/1153) [#1153](https://github.com/Bomret/superdev/issues/1153) [#1153](https://github.com/Bomret/superdev/issues/1153) [#1153](https://github.com/Bomret/superdev/issues/1153) [#1153](https://github.com/Bomret/superdev/issues/1153) [#1153](https://github.com/Bomret/superdev/issues/1153) [#1153](https://github.com/Bomret/superdev/issues/1153) [#1153](https://github.com/Bomret/superdev/issues/1153) [#1153](https://github.com/Bomret/superdev/issues/1153) [#1153](https://github.com/Bomret/superdev/issues/1153) [#1153](https://github.com/Bomret/superdev/issues/1153) [#1153](https://github.com/Bomret/superdev/issues/1153) [#1153](https://github.com/Bomret/superdev/issues/1153) [#1153](https://github.com/Bomret/superdev/issues/1153) [#1153](https://github.com/Bomret/superdev/issues/1153) [#1153](https://github.com/Bomret/superdev/issues/1153) [#1153](https://github.com/Bomret/superdev/issues/1153) [#1153](https://github.com/Bomret/superdev/issues/1153) [#1153](https://github.com/Bomret/superdev/issues/1153) [#1153](https://github.com/Bomret/superdev/issues/1153) [#1153](https://github.com/Bomret/superdev/issues/1153) [#1153](https://github.com/Bomret/superdev/issues/1153) [#1153](https://github.com/Bomret/superdev/issues/1153) [#1153](https://github.com/Bomret/superdev/issues/1153) [#1153](https://github.com/Bomret/superdev/issues/1153) [#1153](https://github.com/Bomret/superdev/issues/1153) [#1153](https://github.com/Bomret/superdev/issues/1153) [#1153](https://github.com/Bomret/superdev/issues/1153) [#1153](https://github.com/Bomret/superdev/issues/1153) [#1153](https://github.com/Bomret/superdev/issues/1153) [#1153](https://github.com/Bomret/superdev/issues/1153) [#1153](https://github.com/Bomret/superdev/issues/1153) [#1153](https://github.com/Bomret/superdev/issues/1153) [#1153](https://github.com/Bomret/superdev/issues/1153) [#1153](https://github.com/Bomret/superdev/issues/1153) [#1153](https://github.com/Bomret/superdev/issues/1153) [#1153](https://github.com/Bomret/superdev/issues/1153) [#1153](https://github.com/Bomret/superdev/issues/1153) [#1153](https://github.com/Bomret/superdev/issues/1153) [#1153](https://github.com/Bomret/superdev/issues/1153) [#1153](https://github.com/Bomret/superdev/issues/1153) [#1153](https://github.com/Bomret/superdev/issues/1153) [#1153](https://github.com/Bomret/superdev/issues/1153) [#1153](https://github.com/Bomret/superdev/issues/1153) [#1153](https://github.com/Bomret/superdev/issues/1153) [#1153](https://github.com/Bomret/superdev/issues/1153) [#1153](https://github.com/Bomret/superdev/issues/1153) [#1153](https://github.com/Bomret/superdev/issues/1153) [#1153](https://github.com/Bomret/superdev/issues/1153) [#1153](https://github.com/Bomret/superdev/issues/1153) [#1153](https://github.com/Bomret/superdev/issues/1153) [#1153](https://github.com/Bomret/superdev/issues/1153) [#1153](https://github.com/Bomret/superdev/issues/1153) [#1153](https://github.com/Bomret/superdev/issues/1153) [#1153](https://github.com/Bomret/superdev/issues/1153) [#1153](https://github.com/Bomret/superdev/issues/1153) [#1153](https://github.com/Bomret/superdev/issues/1153) [#1153](https://github.com/Bomret/superdev/issues/1153) [#1153](https://github.com/Bomret/superdev/issues/1153) [#1153](https://github.com/Bomret/superdev/issues/1153) [#1153](https://github.com/Bomret/superdev/issues/1153) [#1153](https://github.com/Bomret/superdev/issues/1153)


### Performance Improvements

* **test-selection:** run single cases in the build loop ([#1198](https://github.com/Bomret/superdev/issues/1198)) ([8fd0fc7](https://github.com/Bomret/superdev/commit/8fd0fc7ff1d65456011ae5c4912af0ee00443566))

# [0.149.0](https://github.com/Bomret/superdev/compare/v0.148.0...v0.149.0) (2026-12-29)


### Features

* **dispatch-sizing:** size every agent's model and effort to its work ([#1182](https://github.com/Bomret/superdev/issues/1182)) ([2d8a04c](https://github.com/Bomret/superdev/commit/2d8a04cadb05d0446fbfc3c41698903f1f6b3540)), closes [#1183](https://github.com/Bomret/superdev/issues/1183) [#1184](https://github.com/Bomret/superdev/issues/1184)

# [0.148.0](https://github.com/Bomret/superdev/compare/v0.147.1...v0.148.0) (2026-12-29)


### Bug Fixes

* **local-paths:** replace home paths in diff headers, terminal output, and encoded names ([#1139](https://github.com/Bomret/superdev/issues/1139)) ([8db8ff8](https://github.com/Bomret/superdev/commit/8db8ff89c6e9c77a0d26d35e313932f15b2868d8)), closes [#1130](https://github.com/Bomret/superdev/issues/1130)


### Features

* **doc-notes:** hand reported doc places to the documentation pass ([54988b9](https://github.com/Bomret/superdev/commit/54988b9918746f5b732af22a83e43f286410fd95)), closes [#18](https://github.com/Bomret/superdev/issues/18)

## [0.147.1](https://github.com/Bomret/superdev/compare/v0.147.0...v0.147.1) (2026-12-29)


### Bug Fixes

* **remove-run-state-ref:** remove the run-state ref and keep local paths out of run notes ([7eb85e9](https://github.com/Bomret/superdev/commit/7eb85e9ce96a8688c9d2d9e03ae7c7527347a0be)), closes [#1130](https://github.com/Bomret/superdev/issues/1130) [#1135](https://github.com/Bomret/superdev/issues/1135) [#1131](https://github.com/Bomret/superdev/issues/1131) [#1133](https://github.com/Bomret/superdev/issues/1133) [#1134](https://github.com/Bomret/superdev/issues/1134) [#1132](https://github.com/Bomret/superdev/issues/1132)

# [0.147.0](https://github.com/Bomret/superdev/compare/v0.146.0...v0.147.0) (2026-12-28)


### Features

* **plan:** close a hand-written issue once its feature ships ([#1128](https://github.com/Bomret/superdev/issues/1128)) ([252127b](https://github.com/Bomret/superdev/commit/252127b7450f3b36a534c72624100ff1ff062c9d))
* **references:** understand any issue reference in every command ([#1127](https://github.com/Bomret/superdev/issues/1127)) ([928ab6a](https://github.com/Bomret/superdev/commit/928ab6a302b08e34a68c65080d1fc0b438fa0da4))

# [0.146.0](https://github.com/Bomret/superdev/compare/v0.145.0...v0.146.0) (2026-12-26)


### Bug Fixes

* **wrap-up:** cite contract-owned store rules by name ([#1120](https://github.com/Bomret/superdev/issues/1120)) ([99f34a1](https://github.com/Bomret/superdev/commit/99f34a1357dfaa971f59563a327bf61ebd095333))


### Features

* **setup-offers-leftovers:** offer to delete extra sections and the retired bookkeeping file ([#1124](https://github.com/Bomret/superdev/issues/1124)) ([c1a0adb](https://github.com/Bomret/superdev/commit/c1a0adbd40c19a015b81009d413fe96f299defb7)), closes [#1122](https://github.com/Bomret/superdev/issues/1122) [#1122](https://github.com/Bomret/superdev/issues/1122) [#1122](https://github.com/Bomret/superdev/issues/1122)

# [0.145.0](https://github.com/Bomret/superdev/compare/v0.144.0...v0.145.0) (2026-12-24)


### Bug Fixes

* **test-selection:** set the Bash tool timeout on every wait call ([082484b](https://github.com/Bomret/superdev/commit/082484b26cf3e58b497cb7c38d6b0ad4460d4a87)), closes [#307](https://github.com/Bomret/superdev/issues/307)


### Features

* **suite-waiver:** let the operator accept a suite result that is not green, for one commit [#1115](https://github.com/Bomret/superdev/issues/1115) ([#1119](https://github.com/Bomret/superdev/issues/1119)) ([5b7a778](https://github.com/Bomret/superdev/commit/5b7a778b7b89f8cc7ed8d0000d856b5c3d189558)), closes [#1116](https://github.com/Bomret/superdev/issues/1116) [#1116](https://github.com/Bomret/superdev/issues/1116) [#1116](https://github.com/Bomret/superdev/issues/1116) [#1117](https://github.com/Bomret/superdev/issues/1117) [#1118](https://github.com/Bomret/superdev/issues/1118) [#1116](https://github.com/Bomret/superdev/issues/1116)

# [0.144.0](https://github.com/Bomret/superdev/compare/v0.143.0...v0.144.0) (2026-12-23)


### Bug Fixes

* **after-step-concurrent-sessions:** name the other live sessions beside each after-step finding ([#1061](https://github.com/Bomret/superdev/issues/1061)) ([c94be02](https://github.com/Bomret/superdev/commit/c94be0296a60ccbd25119ff637ee911b48d8ee47))
* **isolated-session-write-probe:** refuse commands up front where a desktop worktree session cannot write under the main working tree [#1047](https://github.com/Bomret/superdev/issues/1047) ([10258db](https://github.com/Bomret/superdev/commit/10258dbc0a39beafcf0e53c5286b30766abccfb5)), closes [#1053](https://github.com/Bomret/superdev/issues/1053) [#1052](https://github.com/Bomret/superdev/issues/1052) [#1049](https://github.com/Bomret/superdev/issues/1049) [#1050](https://github.com/Bomret/superdev/issues/1050) [#1048](https://github.com/Bomret/superdev/issues/1048) [#1051](https://github.com/Bomret/superdev/issues/1051)
* **release-runs-shared-lines:** keep release tools out of linked worktrees and split separable shared-anchor criteria [#1077](https://github.com/Bomret/superdev/issues/1077) ([17c1812](https://github.com/Bomret/superdev/commit/17c18121a74c5d62be8ea37a6ff4d406aedd43fa))
* **tests:** release marker-waiting fixture commands on every path ([05356df](https://github.com/Bomret/superdev/commit/05356dfc36c4f6f7e843ebbd901ec12092c500eb)), closes [#waiting-line](https://github.com/Bomret/superdev/issues/waiting-line) [#waiter-interrupt](https://github.com/Bomret/superdev/issues/waiter-interrupt) [#refusals](https://github.com/Bomret/superdev/issues/refusals) [#timing-wait](https://github.com/Bomret/superdev/issues/timing-wait) [#live-holder](https://github.com/Bomret/superdev/issues/live-holder)
* **write-probe:** name the bookkeeping writes that come before the probe ([67e1bfd](https://github.com/Bomret/superdev/commit/67e1bfd2f35e35cd82c8f55af3d20909058b6e12))


### Features

* **conduct-closes-unaided:** close conducted features on the participants' genuine questions alone [#1033](https://github.com/Bomret/superdev/issues/1033) ([515f65b](https://github.com/Bomret/superdev/commit/515f65ba3786eb15e99a36198f701c389bbc310b)), closes [#1038](https://github.com/Bomret/superdev/issues/1038) [#1037](https://github.com/Bomret/superdev/issues/1037) [#1039](https://github.com/Bomret/superdev/issues/1039) [#1035](https://github.com/Bomret/superdev/issues/1035) [#1040](https://github.com/Bomret/superdev/issues/1040) [#1036](https://github.com/Bomret/superdev/issues/1036) [#1040](https://github.com/Bomret/superdev/issues/1040) [#1040](https://github.com/Bomret/superdev/issues/1040) [#1041](https://github.com/Bomret/superdev/issues/1041) [#1041](https://github.com/Bomret/superdev/issues/1041) [#1034](https://github.com/Bomret/superdev/issues/1034)
* **conduct-keeps-moving:** keep conducted runs moving while the operator is asked [#1063](https://github.com/Bomret/superdev/issues/1063) ([3b2a59a](https://github.com/Bomret/superdev/commit/3b2a59a1c8bf04dad08b54cf712015c0486124a9)), closes [#1064](https://github.com/Bomret/superdev/issues/1064) [#1067](https://github.com/Bomret/superdev/issues/1067) [#1066](https://github.com/Bomret/superdev/issues/1066) [#1068](https://github.com/Bomret/superdev/issues/1068) [#1065](https://github.com/Bomret/superdev/issues/1065) [#1069](https://github.com/Bomret/superdev/issues/1069)
* **free-text-merge-consent:** approve a merge ahead of time in your own words [#1085](https://github.com/Bomret/superdev/issues/1085) ([ae4c005](https://github.com/Bomret/superdev/commit/ae4c005e8fc0ceff628424f847252a3c0520a2df)), closes [#1088](https://github.com/Bomret/superdev/issues/1088) [#1086](https://github.com/Bomret/superdev/issues/1086) [#1087](https://github.com/Bomret/superdev/issues/1087) [#1089](https://github.com/Bomret/superdev/issues/1089)
* **inline-small-work:** offer small work inline and let the doc pass correct stale text [#1090](https://github.com/Bomret/superdev/issues/1090) ([793f914](https://github.com/Bomret/superdev/commit/793f914978c395a10a8cdd58e1bff46f48413fbe)), closes [#1091](https://github.com/Bomret/superdev/issues/1091) [#1092](https://github.com/Bomret/superdev/issues/1092) [#1093](https://github.com/Bomret/superdev/issues/1093) [#1094](https://github.com/Bomret/superdev/issues/1094) [#1095](https://github.com/Bomret/superdev/issues/1095)
* **lean-store-seeds:** generic contracts own the issue-tracker seeds' store-generic rules ([7e88b4b](https://github.com/Bomret/superdev/commit/7e88b4bca4e283b4b620728ea8a06655b7147181)), closes [#1015](https://github.com/Bomret/superdev/issues/1015) [#1017](https://github.com/Bomret/superdev/issues/1017) [#1019](https://github.com/Bomret/superdev/issues/1019) [#1016](https://github.com/Bomret/superdev/issues/1016) [#1018](https://github.com/Bomret/superdev/issues/1018) [#1014](https://github.com/Bomret/superdev/issues/1014) [#1014](https://github.com/Bomret/superdev/issues/1014)
* **plan-chain:** cut large work into a chain of reviewable pull requests [#1020](https://github.com/Bomret/superdev/issues/1020) ([520ab05](https://github.com/Bomret/superdev/commit/520ab05823ab57626ceeebd2a2fe7d2da2e6c984)), closes [#1021](https://github.com/Bomret/superdev/issues/1021) [#1022](https://github.com/Bomret/superdev/issues/1022) [#1023](https://github.com/Bomret/superdev/issues/1023)
* **run-state-write-checks:** refuse run-state entries their contract forbids [#1027](https://github.com/Bomret/superdev/issues/1027) ([546bbd1](https://github.com/Bomret/superdev/commit/546bbd15c783dd1ac3bff1e60d9a09a81ba5d74c)), closes [#1030](https://github.com/Bomret/superdev/issues/1030) [#1031](https://github.com/Bomret/superdev/issues/1031) [#1032](https://github.com/Bomret/superdev/issues/1032) [#1029](https://github.com/Bomret/superdev/issues/1029) [#1028](https://github.com/Bomret/superdev/issues/1028)
* **ship-consent-once:** record ship consent on the first yes [#1054](https://github.com/Bomret/superdev/issues/1054) ([f358cc5](https://github.com/Bomret/superdev/commit/f358cc5ed8df71387d1455403a4de178a176fb01)), closes [#1056](https://github.com/Bomret/superdev/issues/1056) [#1055](https://github.com/Bomret/superdev/issues/1055)
* **tool-neutral-repo-docs:** name no tool in repository documents and let the root file stand alone [#1097](https://github.com/Bomret/superdev/issues/1097) ([1a4b6e8](https://github.com/Bomret/superdev/commit/1a4b6e8f0327d8a1e4ae3c8c81b02ca24a3844a4)), closes [#1098](https://github.com/Bomret/superdev/issues/1098) [#1098](https://github.com/Bomret/superdev/issues/1098) [#1098](https://github.com/Bomret/superdev/issues/1098) [#1098](https://github.com/Bomret/superdev/issues/1098) [#1098](https://github.com/Bomret/superdev/issues/1098) [#1098](https://github.com/Bomret/superdev/issues/1098) [#1098](https://github.com/Bomret/superdev/issues/1098) [#1098](https://github.com/Bomret/superdev/issues/1098) [#1098](https://github.com/Bomret/superdev/issues/1098) [#1098](https://github.com/Bomret/superdev/issues/1098) [#1103](https://github.com/Bomret/superdev/issues/1103) [#1103](https://github.com/Bomret/superdev/issues/1103) [#1103](https://github.com/Bomret/superdev/issues/1103) [#1103](https://github.com/Bomret/superdev/issues/1103) [#1103](https://github.com/Bomret/superdev/issues/1103) [#1103](https://github.com/Bomret/superdev/issues/1103) [#1103](https://github.com/Bomret/superdev/issues/1103) [#1101](https://github.com/Bomret/superdev/issues/1101) [#1103](https://github.com/Bomret/superdev/issues/1103) [#1102](https://github.com/Bomret/superdev/issues/1102) [#1103](https://github.com/Bomret/superdev/issues/1103) [#1102](https://github.com/Bomret/superdev/issues/1102) [#1101](https://github.com/Bomret/superdev/issues/1101) [#1103](https://github.com/Bomret/superdev/issues/1103) [#1101](https://github.com/Bomret/superdev/issues/1101) [#1101](https://github.com/Bomret/superdev/issues/1101) [#1101](https://github.com/Bomret/superdev/issues/1101) [#1101](https://github.com/Bomret/superdev/issues/1101) [#1103](https://github.com/Bomret/superdev/issues/1103) [#1099](https://github.com/Bomret/superdev/issues/1099) [#1099](https://github.com/Bomret/superdev/issues/1099) [#1099](https://github.com/Bomret/superdev/issues/1099) [#1099](https://github.com/Bomret/superdev/issues/1099) [#1099](https://github.com/Bomret/superdev/issues/1099) [#1101](https://github.com/Bomret/superdev/issues/1101) [#1101](https://github.com/Bomret/superdev/issues/1101) [#1100](https://github.com/Bomret/superdev/issues/1100) [#1100](https://github.com/Bomret/superdev/issues/1100) [#1100](https://github.com/Bomret/superdev/issues/1100) [#1100](https://github.com/Bomret/superdev/issues/1100) [#1100](https://github.com/Bomret/superdev/issues/1100) [#1100](https://github.com/Bomret/superdev/issues/1100) [#1100](https://github.com/Bomret/superdev/issues/1100) [#1100](https://github.com/Bomret/superdev/issues/1100) [#1106](https://github.com/Bomret/superdev/issues/1106) [#1106](https://github.com/Bomret/superdev/issues/1106) [#1104](https://github.com/Bomret/superdev/issues/1104) [#1104](https://github.com/Bomret/superdev/issues/1104) [#1104](https://github.com/Bomret/superdev/issues/1104) [#1104](https://github.com/Bomret/superdev/issues/1104) [#1104](https://github.com/Bomret/superdev/issues/1104) [#1104](https://github.com/Bomret/superdev/issues/1104) [#1104](https://github.com/Bomret/superdev/issues/1104) [#1104](https://github.com/Bomret/superdev/issues/1104) [#1104](https://github.com/Bomret/superdev/issues/1104) [#1104](https://github.com/Bomret/superdev/issues/1104) [#1104](https://github.com/Bomret/superdev/issues/1104) [#1106](https://github.com/Bomret/superdev/issues/1106) [#1104](https://github.com/Bomret/superdev/issues/1104) [#1104](https://github.com/Bomret/superdev/issues/1104) [#1104](https://github.com/Bomret/superdev/issues/1104) [#1104](https://github.com/Bomret/superdev/issues/1104) [#1104](https://github.com/Bomret/superdev/issues/1104) [#1104](https://github.com/Bomret/superdev/issues/1104) [#1104](https://github.com/Bomret/superdev/issues/1104) [#1104](https://github.com/Bomret/superdev/issues/1104) [#1104](https://github.com/Bomret/superdev/issues/1104) [#1104](https://github.com/Bomret/superdev/issues/1104) [#1105](https://github.com/Bomret/superdev/issues/1105) [#1105](https://github.com/Bomret/superdev/issues/1105) [#1105](https://github.com/Bomret/superdev/issues/1105) [#1105](https://github.com/Bomret/superdev/issues/1105) [#1105](https://github.com/Bomret/superdev/issues/1105) [#1107](https://github.com/Bomret/superdev/issues/1107) [#1105](https://github.com/Bomret/superdev/issues/1105) [#1105](https://github.com/Bomret/superdev/issues/1105)
* **tool-neutral-store-text:** name no tool in store and pull request text [#1071](https://github.com/Bomret/superdev/issues/1071) ([175bef4](https://github.com/Bomret/superdev/commit/175bef451601c0b408fd401c698eaa6e80c307df)), closes [#1075](https://github.com/Bomret/superdev/issues/1075) [#1072](https://github.com/Bomret/superdev/issues/1072) [#1076](https://github.com/Bomret/superdev/issues/1076) [#1074](https://github.com/Bomret/superdev/issues/1074) [#1073](https://github.com/Bomret/superdev/issues/1073) [#1074](https://github.com/Bomret/superdev/issues/1074)

# [0.143.0](https://github.com/Bomret/superdev/compare/v0.142.0...v0.143.0) (2026-12-18)


### Features

* **child-deadline:** bound every headless afk and conduct child session by a wall-clock deadline [#995](https://github.com/Bomret/superdev/issues/995) ([05f53d3](https://github.com/Bomret/superdev/commit/05f53d319f755900a47a6e19bc0b3afa3cf7b7d8)), closes [#996](https://github.com/Bomret/superdev/issues/996) [#997](https://github.com/Bomret/superdev/issues/997) [#999](https://github.com/Bomret/superdev/issues/999) [#998](https://github.com/Bomret/superdev/issues/998)
* **plan-absorbs-named-triage-record:** absorb the triage record the plan's argument names ([4e5ce32](https://github.com/Bomret/superdev/commit/4e5ce32a6f0e3d9cca8f8b0832c1db21af6ee51c)), closes [#1000](https://github.com/Bomret/superdev/issues/1000)
* **prose-questions:** ask questions in prose where a click does not fit [#1005](https://github.com/Bomret/superdev/issues/1005) ([169386d](https://github.com/Bomret/superdev/commit/169386dd71666019c93fb1c069272e853814c7e3)), closes [#1009](https://github.com/Bomret/superdev/issues/1009) [#1007](https://github.com/Bomret/superdev/issues/1007) [#1008](https://github.com/Bomret/superdev/issues/1008) [#1010](https://github.com/Bomret/superdev/issues/1010) [#1006](https://github.com/Bomret/superdev/issues/1006)

# [0.142.0](https://github.com/Bomret/superdev/compare/v0.141.1...v0.142.0) (2026-12-18)


### Bug Fixes

* **ship-question-verbatim:** ask the registered ship question and yes label verbatim ([#993](https://github.com/Bomret/superdev/issues/993)) ([ccf318f](https://github.com/Bomret/superdev/commit/ccf318f657b5fb5952fb7c9107bb099bc12bb8b5))


### Features

* **test-files-list:** list changed test files and let the caller name them in its runner's form [#989](https://github.com/Bomret/superdev/issues/989) ([ed37b50](https://github.com/Bomret/superdev/commit/ed37b5079bf5839a807b638ff416e03bdb9403ad)), closes [#990](https://github.com/Bomret/superdev/issues/990) [#991](https://github.com/Bomret/superdev/issues/991)

## [0.141.1](https://github.com/Bomret/superdev/compare/v0.141.0...v0.141.1) (2026-12-18)


### Bug Fixes

* **step-agent-single-return:** hand back once from a step agent and act on each return once ([8032045](https://github.com/Bomret/superdev/commit/8032045e6af71a489b99cc791bacdb5a6ca69ae3)), closes [#983](https://github.com/Bomret/superdev/issues/983) [#984](https://github.com/Bomret/superdev/issues/984) [#985](https://github.com/Bomret/superdev/issues/985) [#982](https://github.com/Bomret/superdev/issues/982) [#982](https://github.com/Bomret/superdev/issues/982)
* **test-spawn-ceiling:** give test spawns one qualitative ceiling instead of fixed bounds ([5cdc9e7](https://github.com/Bomret/superdev/commit/5cdc9e70634543cc489d3c39b59fcf8187d1df0a)), closes [#977](https://github.com/Bomret/superdev/issues/977) [#976](https://github.com/Bomret/superdev/issues/976) [#975](https://github.com/Bomret/superdev/issues/975) [#974](https://github.com/Bomret/superdev/issues/974)

# [0.141.0](https://github.com/Bomret/superdev/compare/v0.140.0...v0.141.0) (2026-12-17)


* feat(design-sketch-name)!: rename "design page" to "design sketch" and reword its question ([dffc691](https://github.com/Bomret/superdev/commit/dffc6919cbbaa46ae76581501005714ff08b9492)), closes [#969](https://github.com/Bomret/superdev/issues/969) [#969](https://github.com/Bomret/superdev/issues/969)


### Features

* **anchor-identity:** identify a feature by its scope anchor's reference ([#945](https://github.com/Bomret/superdev/issues/945)) ([c60bed3](https://github.com/Bomret/superdev/commit/c60bed3395d6e0bd49c2467c033b37350f50d181)), closes [#948](https://github.com/Bomret/superdev/issues/948) [#949](https://github.com/Bomret/superdev/issues/949) [#952](https://github.com/Bomret/superdev/issues/952) [#954](https://github.com/Bomret/superdev/issues/954) [#951](https://github.com/Bomret/superdev/issues/951) [#951](https://github.com/Bomret/superdev/issues/951) [#953](https://github.com/Bomret/superdev/issues/953) [#946](https://github.com/Bomret/superdev/issues/946) [#947](https://github.com/Bomret/superdev/issues/947) [#955](https://github.com/Bomret/superdev/issues/955) [#950](https://github.com/Bomret/superdev/issues/950)
* **chain-step-agents:** run chain steps as agents in fresh contexts and merge only on recorded consent ([b4e7769](https://github.com/Bomret/superdev/commit/b4e7769ba6254c6fcf0a07a3beaf6c30403ec5f4)), closes [#960](https://github.com/Bomret/superdev/issues/960) [#960](https://github.com/Bomret/superdev/issues/960) [#960](https://github.com/Bomret/superdev/issues/960) [#964](https://github.com/Bomret/superdev/issues/964) [#965](https://github.com/Bomret/superdev/issues/965) [#965](https://github.com/Bomret/superdev/issues/965) [#964](https://github.com/Bomret/superdev/issues/964) [#965](https://github.com/Bomret/superdev/issues/965) [#964](https://github.com/Bomret/superdev/issues/964) [#964](https://github.com/Bomret/superdev/issues/964) [#965](https://github.com/Bomret/superdev/issues/965) [#964](https://github.com/Bomret/superdev/issues/964) [#964](https://github.com/Bomret/superdev/issues/964) [#964](https://github.com/Bomret/superdev/issues/964) [#966](https://github.com/Bomret/superdev/issues/966) [#966](https://github.com/Bomret/superdev/issues/966) [#966](https://github.com/Bomret/superdev/issues/966) [#966](https://github.com/Bomret/superdev/issues/966) [#966](https://github.com/Bomret/superdev/issues/966) [#966](https://github.com/Bomret/superdev/issues/966) [#963](https://github.com/Bomret/superdev/issues/963) [#963](https://github.com/Bomret/superdev/issues/963) [#963](https://github.com/Bomret/superdev/issues/963) [#963](https://github.com/Bomret/superdev/issues/963) [#963](https://github.com/Bomret/superdev/issues/963) [#961](https://github.com/Bomret/superdev/issues/961) [#962](https://github.com/Bomret/superdev/issues/962) [#967](https://github.com/Bomret/superdev/issues/967) [#962](https://github.com/Bomret/superdev/issues/962) [#962](https://github.com/Bomret/superdev/issues/962) [#967](https://github.com/Bomret/superdev/issues/967) [#967](https://github.com/Bomret/superdev/issues/967) [#961](https://github.com/Bomret/superdev/issues/961) [#961](https://github.com/Bomret/superdev/issues/961) [#962](https://github.com/Bomret/superdev/issues/962) [#961](https://github.com/Bomret/superdev/issues/961) [#962](https://github.com/Bomret/superdev/issues/962) [#962](https://github.com/Bomret/superdev/issues/962) [#959](https://github.com/Bomret/superdev/issues/959) [#959](https://github.com/Bomret/superdev/issues/959) [#959](https://github.com/Bomret/superdev/issues/959) [#959](https://github.com/Bomret/superdev/issues/959) [#959](https://github.com/Bomret/superdev/issues/959) [#959](https://github.com/Bomret/superdev/issues/959) [#959](https://github.com/Bomret/superdev/issues/959) [#959](https://github.com/Bomret/superdev/issues/959) [#959](https://github.com/Bomret/superdev/issues/959) [#959](https://github.com/Bomret/superdev/issues/959)
* **outside-blockers:** honor a native blocker outside the feature as a wait ([b20917d](https://github.com/Bomret/superdev/commit/b20917d9672ba6a312f23d8be7b29cbba76046fe)), closes [#941](https://github.com/Bomret/superdev/issues/941) [#940](https://github.com/Bomret/superdev/issues/940) [#939](https://github.com/Bomret/superdev/issues/939)
* **structural-verdict-gate:** state a checked structural verdict in plan and offer the target on a new plan ([b4049d0](https://github.com/Bomret/superdev/commit/b4049d01f56ff02ad7005f37add7e96ab20c2929)), closes [#935](https://github.com/Bomret/superdev/issues/935) [#938](https://github.com/Bomret/superdev/issues/938) [#937](https://github.com/Bomret/superdev/issues/937) [#936](https://github.com/Bomret/superdev/issues/936) [Bomret/superdev#935](https://github.com/Bomret/superdev/issues/935)


### BREAKING CHANGES

* abandon takes --design-sketch in place of --design-page,
its inventory item kind is design-sketch, and intents carry a
`Design sketch: <name>` line; an older `Design page:` line is no longer read.

# [0.140.0](https://github.com/Bomret/superdev/compare/v0.139.1...v0.140.0) (2026-12-14)


### Features

* **runs-jsonl:** write the run trace as trace.jsonl from scope.js alone ([7127f07](https://github.com/Bomret/superdev/commit/7127f077cc5fd50597396134b33820ac8504949a)), closes [#927](https://github.com/Bomret/superdev/issues/927) [#930](https://github.com/Bomret/superdev/issues/930) [#928](https://github.com/Bomret/superdev/issues/928) [#929](https://github.com/Bomret/superdev/issues/929) [#931](https://github.com/Bomret/superdev/issues/931) [#927](https://github.com/Bomret/superdev/issues/927) [#waiting-line](https://github.com/Bomret/superdev/issues/waiting-line)

## [0.139.1](https://github.com/Bomret/superdev/compare/v0.139.0...v0.139.1) (2026-12-10)


### Bug Fixes

* **scope-anchor:** read two or more closed roots with no open one as ambiguous ([#916](https://github.com/Bomret/superdev/issues/916)) ([82c1823](https://github.com/Bomret/superdev/commit/82c1823e8d8f2227af0d42190dd37838a32314f7))
* **slice-store-seed-holes:** define every shape a slice-store seed meets and agree with its callers ([36fb6d1](https://github.com/Bomret/superdev/commit/36fb6d1a03bd1ac8c0325de17a498c1774f392f0)), closes [#917](https://github.com/Bomret/superdev/issues/917) [#924](https://github.com/Bomret/superdev/issues/924) [#920](https://github.com/Bomret/superdev/issues/920) [#922](https://github.com/Bomret/superdev/issues/922) [#918](https://github.com/Bomret/superdev/issues/918) [#919](https://github.com/Bomret/superdev/issues/919) [#921](https://github.com/Bomret/superdev/issues/921) [#923](https://github.com/Bomret/superdev/issues/923)

# [0.139.0](https://github.com/Bomret/superdev/compare/v0.138.1...v0.139.0) (2026-12-10)


### Bug Fixes

* **design-page-followups:** remove plan's page on a failed off-ramp cut, and clear unverified marks against the code only ([#914](https://github.com/Bomret/superdev/issues/914)) ([dc9ec60](https://github.com/Bomret/superdev/commit/dc9ec603b25ab31abd54747b5ea2eabdb278e491)), closes [#909](https://github.com/Bomret/superdev/issues/909) [#910](https://github.com/Bomret/superdev/issues/910)
* **linear-time:** start timePair's calibration on a clock step and span five steps ([#912](https://github.com/Bomret/superdev/issues/912)) ([e70394e](https://github.com/Bomret/superdev/commit/e70394e74cc3c35fbe814c9d785506c8774872a4)), closes [#892](https://github.com/Bomret/superdev/issues/892)
* **status-live-sessions:** let status see brainstorm and plan sessions that hold no fresh run lock ([#885](https://github.com/Bomret/superdev/issues/885)) ([2b1f457](https://github.com/Bomret/superdev/commit/2b1f457c5820e04784d13d5637ec02418febf52a)), closes [#888](https://github.com/Bomret/superdev/issues/888) [#888](https://github.com/Bomret/superdev/issues/888) [#887](https://github.com/Bomret/superdev/issues/887) [#886](https://github.com/Bomret/superdev/issues/886) [#890](https://github.com/Bomret/superdev/issues/890) [#889](https://github.com/Bomret/superdev/issues/889) [#889](https://github.com/Bomret/superdev/issues/889) [#889](https://github.com/Bomret/superdev/issues/889)


### Features

* **live-feature-labels:** keep a feature label only while its feature has open work ([05fd232](https://github.com/Bomret/superdev/commit/05fd23212b636e07b5767d5562801e7dad1ca3c3)), closes [#881](https://github.com/Bomret/superdev/issues/881) [#879](https://github.com/Bomret/superdev/issues/879) [#877](https://github.com/Bomret/superdev/issues/877) [#720](https://github.com/Bomret/superdev/issues/720) [#878](https://github.com/Bomret/superdev/issues/878) [#880](https://github.com/Bomret/superdev/issues/880) [#882](https://github.com/Bomret/superdev/issues/882) [#876](https://github.com/Bomret/superdev/issues/876)
* **living-design-page:** keep a living design page through brainstorm and plan ([#866](https://github.com/Bomret/superdev/issues/866)) ([bb577a5](https://github.com/Bomret/superdev/commit/bb577a5cb32b079d51d32ebb85a7c2bd4cfefd0a)), closes [#874](https://github.com/Bomret/superdev/issues/874) [#874](https://github.com/Bomret/superdev/issues/874) [#874](https://github.com/Bomret/superdev/issues/874) [#871](https://github.com/Bomret/superdev/issues/871) [#868](https://github.com/Bomret/superdev/issues/868) [#873](https://github.com/Bomret/superdev/issues/873) [#867](https://github.com/Bomret/superdev/issues/867) [#873](https://github.com/Bomret/superdev/issues/873) [#868](https://github.com/Bomret/superdev/issues/868) [#869](https://github.com/Bomret/superdev/issues/869) [#869](https://github.com/Bomret/superdev/issues/869) [#872](https://github.com/Bomret/superdev/issues/872) [#870](https://github.com/Bomret/superdev/issues/870)
* **related-defects:** fix every defect related to the scope inside the run ([baa04a0](https://github.com/Bomret/superdev/commit/baa04a0848858cc17e5f0680e3c6f0216af943aa)), closes [#903](https://github.com/Bomret/superdev/issues/903) [#903](https://github.com/Bomret/superdev/issues/903) [#904](https://github.com/Bomret/superdev/issues/904) [#859](https://github.com/Bomret/superdev/issues/859) [#884](https://github.com/Bomret/superdev/issues/884) [#829](https://github.com/Bomret/superdev/issues/829) [#892](https://github.com/Bomret/superdev/issues/892) [#903](https://github.com/Bomret/superdev/issues/903) [#906](https://github.com/Bomret/superdev/issues/906) [#903](https://github.com/Bomret/superdev/issues/903) [#905](https://github.com/Bomret/superdev/issues/905) [#903](https://github.com/Bomret/superdev/issues/903) [#907](https://github.com/Bomret/superdev/issues/907) [#903](https://github.com/Bomret/superdev/issues/903) [#908](https://github.com/Bomret/superdev/issues/908) [#903](https://github.com/Bomret/superdev/issues/903) [#903](https://github.com/Bomret/superdev/issues/903)
* **target-architecture:** add a target architecture that plan writes and the chain steers by ([d929039](https://github.com/Bomret/superdev/commit/d929039bc33cf827005ecdbd4f8aee653fadfcb0)), closes [#893](https://github.com/Bomret/superdev/issues/893)

## [0.138.1](https://github.com/Bomret/superdev/compare/v0.138.0...v0.138.1) (2026-12-10)


### Bug Fixes

* **blocker-identity:** identify a native blocker by repository and number in the GitHub and Forgejo seeds ([ebed9d6](https://github.com/Bomret/superdev/commit/ebed9d69d3b89073ca0d0ce03841b91164762f2a)), closes [#861](https://github.com/Bomret/superdev/issues/861)

# [0.138.0](https://github.com/Bomret/superdev/compare/v0.137.0...v0.138.0) (2026-12-10)


### Features

* **own-store-sub-issues:** use GitHub's native sub-issue and blocked-by relations in this repository's store ([18db60d](https://github.com/Bomret/superdev/commit/18db60deaa252df7f4e08a690309ccbc35691564)), closes [#856](https://github.com/Bomret/superdev/issues/856) [#858](https://github.com/Bomret/superdev/issues/858) [#only](https://github.com/Bomret/superdev/issues/only) [#857](https://github.com/Bomret/superdev/issues/857)

# [0.137.0](https://github.com/Bomret/superdev/compare/v0.136.0...v0.137.0) (2026-12-09)


### Bug Fixes

* **slot-holder-pid-reuse:** reclaim a test slot whose holder's pid was reused ([0aa0567](https://github.com/Bomret/superdev/commit/0aa0567b0597c53b4c2aa1a55f7646a079a0e3cb)), closes [#831](https://github.com/Bomret/superdev/issues/831) [#831](https://github.com/Bomret/superdev/issues/831) [#831](https://github.com/Bomret/superdev/issues/831) [#831](https://github.com/Bomret/superdev/issues/831) [#831](https://github.com/Bomret/superdev/issues/831) [#831](https://github.com/Bomret/superdev/issues/831)


### Features

* **conduct-now-line:** show what each running session is doing now ([653718a](https://github.com/Bomret/superdev/commit/653718adc55c3b190c57260e71d06c7539a73cd7)), closes [#836](https://github.com/Bomret/superdev/issues/836) [#837](https://github.com/Bomret/superdev/issues/837) [#838](https://github.com/Bomret/superdev/issues/838) [#835](https://github.com/Bomret/superdev/issues/835)
* **sketch-static-diagrams:** render design sketch diagrams as static SVG in every viewer ([2f15c56](https://github.com/Bomret/superdev/commit/2f15c56730a00257708d2c2d8352ddf4f77083ee)), closes [#840](https://github.com/Bomret/superdev/issues/840) [#843](https://github.com/Bomret/superdev/issues/843) [#841](https://github.com/Bomret/superdev/issues/841) [#842](https://github.com/Bomret/superdev/issues/842) [#840](https://github.com/Bomret/superdev/issues/840) [#840](https://github.com/Bomret/superdev/issues/840) [#840](https://github.com/Bomret/superdev/issues/840)

# [0.136.0](https://github.com/Bomret/superdev/compare/v0.135.0...v0.136.0) (2026-12-09)


### Features

* **conduct-observe-steer:** let the conductor see and steer running sessions ([908cdee](https://github.com/Bomret/superdev/commit/908cdeecffc45526cf24c00e7d239fd864ba091f)), closes [#821](https://github.com/Bomret/superdev/issues/821) [#825](https://github.com/Bomret/superdev/issues/825) [#825](https://github.com/Bomret/superdev/issues/825) [#828](https://github.com/Bomret/superdev/issues/828) [#826](https://github.com/Bomret/superdev/issues/826) [#827](https://github.com/Bomret/superdev/issues/827) [#827](https://github.com/Bomret/superdev/issues/827) [#826](https://github.com/Bomret/superdev/issues/826) [#827](https://github.com/Bomret/superdev/issues/827) [#822](https://github.com/Bomret/superdev/issues/822) [#822](https://github.com/Bomret/superdev/issues/822) [#822](https://github.com/Bomret/superdev/issues/822) [#822](https://github.com/Bomret/superdev/issues/822) [#823](https://github.com/Bomret/superdev/issues/823) [#823](https://github.com/Bomret/superdev/issues/823) [#823](https://github.com/Bomret/superdev/issues/823) [#823](https://github.com/Bomret/superdev/issues/823) [#824](https://github.com/Bomret/superdev/issues/824) [#824](https://github.com/Bomret/superdev/issues/824) [#821](https://github.com/Bomret/superdev/issues/821)

# [0.135.0](https://github.com/Bomret/superdev/compare/v0.134.1...v0.135.0) (2026-12-08)


### Bug Fixes

* **operator-config:** name an unparsable info.json for every reader ([88b1251](https://github.com/Bomret/superdev/commit/88b1251cd44fa8760e23164777ba25c84c306a47)), closes [#800](https://github.com/Bomret/superdev/issues/800)


### Features

* **cross-repo-dod-ownership:** give a cross-repository criterion to its integrating repository ([0d2d854](https://github.com/Bomret/superdev/commit/0d2d854376eb3257cef9c21860a15ede1c04661b)), closes [#792](https://github.com/Bomret/superdev/issues/792) [#792](https://github.com/Bomret/superdev/issues/792) [#793](https://github.com/Bomret/superdev/issues/793) [#795](https://github.com/Bomret/superdev/issues/795) [#794](https://github.com/Bomret/superdev/issues/794) [#796](https://github.com/Bomret/superdev/issues/796) [#792](https://github.com/Bomret/superdev/issues/792) [#792](https://github.com/Bomret/superdev/issues/792) [#792](https://github.com/Bomret/superdev/issues/792)
* **fewer-test-runs:** two test commands, no fail-to-pass, reuse of a passing run, and a test guard ([#809](https://github.com/Bomret/superdev/issues/809)) ([bca0e69](https://github.com/Bomret/superdev/commit/bca0e695ae908368331b4c37c55cc9a6fb1b7aeb)), closes [#813](https://github.com/Bomret/superdev/issues/813) [#814](https://github.com/Bomret/superdev/issues/814) [#817](https://github.com/Bomret/superdev/issues/817) [#811](https://github.com/Bomret/superdev/issues/811) [#744](https://github.com/Bomret/superdev/issues/744) [#816](https://github.com/Bomret/superdev/issues/816) [#810](https://github.com/Bomret/superdev/issues/810) [#812](https://github.com/Bomret/superdev/issues/812) [#812](https://github.com/Bomret/superdev/issues/812) [#815](https://github.com/Bomret/superdev/issues/815)
* **sibling-repositories:** start a shared scope from any sibling repository ([#785](https://github.com/Bomret/superdev/issues/785)) ([7ce7b3a](https://github.com/Bomret/superdev/commit/7ce7b3afa0de2d314593ac6e2f2e3f6a4bdb48f2)), closes [#788](https://github.com/Bomret/superdev/issues/788) [#788](https://github.com/Bomret/superdev/issues/788) [#787](https://github.com/Bomret/superdev/issues/787) [#786](https://github.com/Bomret/superdev/issues/786) [#789](https://github.com/Bomret/superdev/issues/789) [#790](https://github.com/Bomret/superdev/issues/790) [#790](https://github.com/Bomret/superdev/issues/790) [#787](https://github.com/Bomret/superdev/issues/787) [#786](https://github.com/Bomret/superdev/issues/786) [#789](https://github.com/Bomret/superdev/issues/789) [#789](https://github.com/Bomret/superdev/issues/789) [#790](https://github.com/Bomret/superdev/issues/790) [#791](https://github.com/Bomret/superdev/issues/791)

## [0.134.1](https://github.com/Bomret/superdev/compare/v0.134.0...v0.134.1) (2026-12-07)


### Bug Fixes

* **headless-bg-wait:** keep headless sessions waiting for their background work ([#797](https://github.com/Bomret/superdev/issues/797)) ([434c6e8](https://github.com/Bomret/superdev/commit/434c6e81073c4679dae93166c3b40bb54cdd750e))
* **prefixed-agent-types:** read only a superdev-prefixed agent type as superdev's ([df47fbd](https://github.com/Bomret/superdev/commit/df47fbdbd57bff075b8de2a5a56a58d1d3f478c2)), closes [#778](https://github.com/Bomret/superdev/issues/778) [#780](https://github.com/Bomret/superdev/issues/780)

# [0.134.0](https://github.com/Bomret/superdev/compare/v0.133.1...v0.134.0) (2026-12-06)


### Features

* **agent-delegation:** let agents spawn child agents under a spawn guard ([1ed2e7e](https://github.com/Bomret/superdev/commit/1ed2e7e9cccf57bb7fc3874549fb62aa3469e6e1)), closes [#773](https://github.com/Bomret/superdev/issues/773) [#776](https://github.com/Bomret/superdev/issues/776) [#777](https://github.com/Bomret/superdev/issues/777) [#775](https://github.com/Bomret/superdev/issues/775) [#774](https://github.com/Bomret/superdev/issues/774)

## [0.133.1](https://github.com/Bomret/superdev/compare/v0.133.0...v0.133.1) (2026-12-05)


### Bug Fixes

* **afk-repair:** document restarts the scope review once, and unattended doc stops block the anchor ([ea862eb](https://github.com/Bomret/superdev/commit/ea862eb4f5fcd9b9855bd8e87683f0444e459733)), closes [#764](https://github.com/Bomret/superdev/issues/764) [#765](https://github.com/Bomret/superdev/issues/765) [#763](https://github.com/Bomret/superdev/issues/763)

# [0.133.0](https://github.com/Bomret/superdev/compare/v0.132.0...v0.133.0) (2026-12-05)


### Features

* **afk:** drive each planned anchor through merge and close, unattended ([#757](https://github.com/Bomret/superdev/issues/757)) ([a26f669](https://github.com/Bomret/superdev/commit/a26f669c2fb5e7e800770ce10ab3d6089d6d0ba0)), closes [#751](https://github.com/Bomret/superdev/issues/751) [#750](https://github.com/Bomret/superdev/issues/750) [#750](https://github.com/Bomret/superdev/issues/750) [#750](https://github.com/Bomret/superdev/issues/750) [#753](https://github.com/Bomret/superdev/issues/753) [#753](https://github.com/Bomret/superdev/issues/753) [#753](https://github.com/Bomret/superdev/issues/753) [#754](https://github.com/Bomret/superdev/issues/754) [#754](https://github.com/Bomret/superdev/issues/754) [#754](https://github.com/Bomret/superdev/issues/754) [#752](https://github.com/Bomret/superdev/issues/752) [#752](https://github.com/Bomret/superdev/issues/752) [#749](https://github.com/Bomret/superdev/issues/749) [#749](https://github.com/Bomret/superdev/issues/749)

# [0.132.0](https://github.com/Bomret/superdev/compare/v0.131.0...v0.132.0) (2026-12-05)


### Features

* **conduct:** conduct a shared-anchor feature across repositories from one session ([171ba13](https://github.com/Bomret/superdev/commit/171ba133ae231a9cee8e6d2363dfb5add9d4437c)), closes [#733](https://github.com/Bomret/superdev/issues/733) [#732](https://github.com/Bomret/superdev/issues/732) [#734](https://github.com/Bomret/superdev/issues/734) [#734](https://github.com/Bomret/superdev/issues/734) [#736](https://github.com/Bomret/superdev/issues/736) [#737](https://github.com/Bomret/superdev/issues/737) [#738](https://github.com/Bomret/superdev/issues/738) [#739](https://github.com/Bomret/superdev/issues/739) [Bomret/superdev#732](https://github.com/Bomret/superdev/issues/732)

# [0.131.0](https://github.com/Bomret/superdev/compare/v0.130.2...v0.131.0) (2026-12-05)


### Bug Fixes

* **body-edit-producers:** state the Edit an issue's body producer as a rule, not a list ([0901dd1](https://github.com/Bomret/superdev/commit/0901dd1f7c8ee92745a0c6b79c33a020ccc1e2a3)), closes [#709](https://github.com/Bomret/superdev/issues/709)
* **remote-stderr-escapes:** strip terminal controls from remote-chosen git stderr in failure lines ([80ad38b](https://github.com/Bomret/superdev/commit/80ad38b6424642ed07a85ef3f8bdde06f9022c55)), closes [#703](https://github.com/Bomret/superdev/issues/703) [#704](https://github.com/Bomret/superdev/issues/704) [#704](https://github.com/Bomret/superdev/issues/704) [#704](https://github.com/Bomret/superdev/issues/704) [#705](https://github.com/Bomret/superdev/issues/705) [#705](https://github.com/Bomret/superdev/issues/705) [#703](https://github.com/Bomret/superdev/issues/703) [#703](https://github.com/Bomret/superdev/issues/703) [#703](https://github.com/Bomret/superdev/issues/703)
* **remote-text-hardening:** remote-chosen text decides no push verdict and hides no invisible characters ([5819da8](https://github.com/Bomret/superdev/commit/5819da83ddb04ade6ab163d9be019d3308efee9e)), closes [#712](https://github.com/Bomret/superdev/issues/712) [#713](https://github.com/Bomret/superdev/issues/713) [#711](https://github.com/Bomret/superdev/issues/711) [#hung-worktree](https://github.com/Bomret/superdev/issues/hung-worktree)


### Features

* **publish-kb-parsing-reporting:** fix publish-kb parsing and reporting, and add staged-page checks ([9cb9dbf](https://github.com/Bomret/superdev/commit/9cb9dbf01aca65625c88efbd903cf723088b0f53)), closes [#721](https://github.com/Bomret/superdev/issues/721) [#725](https://github.com/Bomret/superdev/issues/725) [#727](https://github.com/Bomret/superdev/issues/727) [#729](https://github.com/Bomret/superdev/issues/729) [#726](https://github.com/Bomret/superdev/issues/726) [#724](https://github.com/Bomret/superdev/issues/724) [#728](https://github.com/Bomret/superdev/issues/728) [#722](https://github.com/Bomret/superdev/issues/722) [#723](https://github.com/Bomret/superdev/issues/723)


### Performance Improvements

* **doc-writer-skip:** spare the doc-writer when the inline doc pass is still fresh ([55e6623](https://github.com/Bomret/superdev/commit/55e66237649ea005ff9056a8e12b84f836a3859e)), closes [#717](https://github.com/Bomret/superdev/issues/717) [#719](https://github.com/Bomret/superdev/issues/719) [#718](https://github.com/Bomret/superdev/issues/718)

## [0.130.2](https://github.com/Bomret/superdev/compare/v0.130.1...v0.130.2) (2026-12-03)


### Bug Fixes

* **progress-log-trim:** drop progress-log sections no agent acts on ([#701](https://github.com/Bomret/superdev/issues/701)) ([3ee3e30](https://github.com/Bomret/superdev/commit/3ee3e30cf73a8e1585a26531a427de52f771f7f6))
* **reviewer-log-append:** let the slice-reviewer's progress-log append pass merge-guard ([#702](https://github.com/Bomret/superdev/issues/702)) ([55fd2da](https://github.com/Bomret/superdev/commit/55fd2da83b281121a7f4a2847ad5676fdf5da47a))

## [0.130.1](https://github.com/Bomret/superdev/compare/v0.130.0...v0.130.1) (2026-12-03)


### Bug Fixes

* **ship-covered-tip:** merge only a covered tip at ship ([f118b74](https://github.com/Bomret/superdev/commit/f118b74eeba7dfbaff50c6e539ac50cd56ab647a)), closes [#697](https://github.com/Bomret/superdev/issues/697) [#699](https://github.com/Bomret/superdev/issues/699) [#698](https://github.com/Bomret/superdev/issues/698) [#696](https://github.com/Bomret/superdev/issues/696) [#696](https://github.com/Bomret/superdev/issues/696)
* **snapshot-non-utf8-names:** keep the shell-write note working past a non-UTF-8 file name and never name it ([cdf8590](https://github.com/Bomret/superdev/commit/cdf8590ffeadf7e96ffe6f93d38886a8f78734f4)), closes [#694](https://github.com/Bomret/superdev/issues/694) [#694](https://github.com/Bomret/superdev/issues/694) [#694](https://github.com/Bomret/superdev/issues/694) [#694](https://github.com/Bomret/superdev/issues/694)

# [0.130.0](https://github.com/Bomret/superdev/compare/v0.129.0...v0.130.0) (2026-12-01)


### Bug Fixes

* **snapshot-budget-order:** spend the shell-write snapshot budget smallest file first ([641344c](https://github.com/Bomret/superdev/commit/641344c1b575183e72ca0511e0c69e3084dab2eb))
* **snapshot-unhashable-files:** hold a file the shell-write snapshot cannot hash as unhashed ([aa3d026](https://github.com/Bomret/superdev/commit/aa3d02689713e6a22c63eb187aa0d27747b30c47)), closes [#690](https://github.com/Bomret/superdev/issues/690)


### Features

* **shell-edit-nudge:** report a Bash call's file writes in a run tree to the agent ([5c31b52](https://github.com/Bomret/superdev/commit/5c31b529664d4f571abbfbf76140da41c8f542ce)), closes [#684](https://github.com/Bomret/superdev/issues/684) [#685](https://github.com/Bomret/superdev/issues/685) [#683](https://github.com/Bomret/superdev/issues/683) [#682](https://github.com/Bomret/superdev/issues/682)

# [0.129.0](https://github.com/Bomret/superdev/compare/v0.128.1...v0.129.0) (2026-11-30)


### Bug Fixes

* **update-notice-consistency:** name the README's update commands in update-check and share the release pattern ([b90af31](https://github.com/Bomret/superdev/commit/b90af3100b6e78556f284cbb83969c31af3d63e8)), closes [#677](https://github.com/Bomret/superdev/issues/677) [#678](https://github.com/Bomret/superdev/issues/678)


### Features

* **running-version-check:** warn at session start when a superdev checkout's version differs from the running superdev ([f812a30](https://github.com/Bomret/superdev/commit/f812a305290879c4935a2e0dbf1a7349ca69beb1)), closes [#676](https://github.com/Bomret/superdev/issues/676) [#676](https://github.com/Bomret/superdev/issues/676) [#676](https://github.com/Bomret/superdev/issues/676) [#676](https://github.com/Bomret/superdev/issues/676)

## [0.128.1](https://github.com/Bomret/superdev/compare/v0.128.0...v0.128.1) (2026-11-29)


### Bug Fixes

* **run-state-push-refusal:** read only git's own lease rejection as moved, and quote a remote's refusal reason ([db2481f](https://github.com/Bomret/superdev/commit/db2481f50c0e4e443cb7f823de17689b0cddd9a1)), closes [#673](https://github.com/Bomret/superdev/issues/673) [#435](https://github.com/Bomret/superdev/issues/435) [#673](https://github.com/Bomret/superdev/issues/673) [#673](https://github.com/Bomret/superdev/issues/673) [#673](https://github.com/Bomret/superdev/issues/673) [#673](https://github.com/Bomret/superdev/issues/673)

# [0.128.0](https://github.com/Bomret/superdev/compare/v0.127.0...v0.128.0) (2026-11-29)


### Bug Fixes

* **ship-question-condition:** state when submit-pr asks the ship question and when ship waits on CI ([ee572a5](https://github.com/Bomret/superdev/commit/ee572a5e070fdade2fdc59f748796ec8f4ff182f)), closes [#661](https://github.com/Bomret/superdev/issues/661) [#662](https://github.com/Bomret/superdev/issues/662) [#660](https://github.com/Bomret/superdev/issues/660)


### Features

* **ship-required-checks:** wait on checks the host still runs after a refused merge, and check the full command reaches every test framework ([707051e](https://github.com/Bomret/superdev/commit/707051e1d3f660ad9a872e33c95be75c15fb4c44)), closes [#657](https://github.com/Bomret/superdev/issues/657) [#656](https://github.com/Bomret/superdev/issues/656) [#656](https://github.com/Bomret/superdev/issues/656) [#655](https://github.com/Bomret/superdev/issues/655) [#654](https://github.com/Bomret/superdev/issues/654) [#654](https://github.com/Bomret/superdev/issues/654) [#654](https://github.com/Bomret/superdev/issues/654) [#654](https://github.com/Bomret/superdev/issues/654) [#654](https://github.com/Bomret/superdev/issues/654)
* **sweep-unread:** reconcile the sweep's size caution against each leg's Unread line and put every judgment to the operator ([4f4d005](https://github.com/Bomret/superdev/commit/4f4d005eec837a45a767f6f7f77aed1f6ba47106)), closes [#664](https://github.com/Bomret/superdev/issues/664) [#665](https://github.com/Bomret/superdev/issues/665) [#670](https://github.com/Bomret/superdev/issues/670) [#667](https://github.com/Bomret/superdev/issues/667) [#666](https://github.com/Bomret/superdev/issues/666) [#669](https://github.com/Bomret/superdev/issues/669) [#668](https://github.com/Bomret/superdev/issues/668)

# [0.127.0](https://github.com/Bomret/superdev/compare/v0.126.0...v0.127.0) (2026-11-29)


### Bug Fixes

* **fail-to-pass-verdicts:** correct lock-file, behind-the-tip, overlay-close, and unclosable verdicts ([ca7b0aa](https://github.com/Bomret/superdev/commit/ca7b0aa5d2a2f19dd958f296f908c35667db1165)), closes [#645](https://github.com/Bomret/superdev/issues/645) [#646](https://github.com/Bomret/superdev/issues/646) [#646](https://github.com/Bomret/superdev/issues/646) [#649](https://github.com/Bomret/superdev/issues/649) [#649](https://github.com/Bomret/superdev/issues/649) [#648](https://github.com/Bomret/superdev/issues/648) [#648](https://github.com/Bomret/superdev/issues/648) [#648](https://github.com/Bomret/superdev/issues/648) [#647](https://github.com/Bomret/superdev/issues/647) [#647](https://github.com/Bomret/superdev/issues/647) [#644](https://github.com/Bomret/superdev/issues/644) [#644](https://github.com/Bomret/superdev/issues/644) [#644](https://github.com/Bomret/superdev/issues/644) [#644](https://github.com/Bomret/superdev/issues/644) [#644](https://github.com/Bomret/superdev/issues/644) [#644](https://github.com/Bomret/superdev/issues/644)
* **kb-body-cleanup:** remove the kb-body directory when the body write fails ([8072b6f](https://github.com/Bomret/superdev/commit/8072b6fe91cb8cf3071bc6c98350e198a26f5a81)), closes [#637](https://github.com/Bomret/superdev/issues/637) [#505](https://github.com/Bomret/superdev/issues/505)
* **lock-file-names:** classify every tool-written lock file as no test path ([a908aad](https://github.com/Bomret/superdev/commit/a908aad8abab712895aac1886c830e892b400f4c)), closes [#652](https://github.com/Bomret/superdev/issues/652) [#650](https://github.com/Bomret/superdev/issues/650) [#652](https://github.com/Bomret/superdev/issues/652) [#652](https://github.com/Bomret/superdev/issues/652)


### Features

* **config-reads:** read configuration values and cited store calls in one call each ([f24b94e](https://github.com/Bomret/superdev/commit/f24b94e5f7900be2b71fd4096aea403f5c3ddfc0)), closes [#631](https://github.com/Bomret/superdev/issues/631) [#632](https://github.com/Bomret/superdev/issues/632) [#602](https://github.com/Bomret/superdev/issues/602) [#633](https://github.com/Bomret/superdev/issues/633) [#635](https://github.com/Bomret/superdev/issues/635) [#634](https://github.com/Bomret/superdev/issues/634)
* **timing-run-slot:** run the test audit's timing command under a test slot ([#626](https://github.com/Bomret/superdev/issues/626)) ([53cc778](https://github.com/Bomret/superdev/commit/53cc778378da8a6b40edb615a8a788017629ab58)), closes [#628](https://github.com/Bomret/superdev/issues/628) [#628](https://github.com/Bomret/superdev/issues/628) [#628](https://github.com/Bomret/superdev/issues/628) [#628](https://github.com/Bomret/superdev/issues/628) [#629](https://github.com/Bomret/superdev/issues/629) [#627](https://github.com/Bomret/superdev/issues/627)

# [0.126.0](https://github.com/Bomret/superdev/compare/v0.125.1...v0.126.0) (2026-11-27)


### Features

* **test-slots:** share per-repository test slots and wait out every test run in the background ([f31cde8](https://github.com/Bomret/superdev/commit/f31cde887e7d1bb3ecb2610d7830ee3f073d6398)), closes [#617](https://github.com/Bomret/superdev/issues/617) [#621](https://github.com/Bomret/superdev/issues/621) [#620](https://github.com/Bomret/superdev/issues/620) [#622](https://github.com/Bomret/superdev/issues/622) [#619](https://github.com/Bomret/superdev/issues/619) [#618](https://github.com/Bomret/superdev/issues/618)

## [0.125.1](https://github.com/Bomret/superdev/compare/v0.125.0...v0.125.1) (2026-11-27)


### Bug Fixes

* **bounded-git-reads:** bound the shared local git reads, and refuse a killed read as no verdict ([e612511](https://github.com/Bomret/superdev/commit/e6125111d181c07ba513cbc2ca23a1a44279acdd)), closes [#611](https://github.com/Bomret/superdev/issues/611) [#613](https://github.com/Bomret/superdev/issues/613) [#612](https://github.com/Bomret/superdev/issues/612) [#614](https://github.com/Bomret/superdev/issues/614) [#611](https://github.com/Bomret/superdev/issues/611) [#611](https://github.com/Bomret/superdev/issues/611) [#611](https://github.com/Bomret/superdev/issues/611) [#611](https://github.com/Bomret/superdev/issues/611) [#611](https://github.com/Bomret/superdev/issues/611) [#611](https://github.com/Bomret/superdev/issues/611)

# [0.125.0](https://github.com/Bomret/superdev/compare/v0.124.0...v0.125.0) (2026-11-26)


### Bug Fixes

* **prototype-push:** record a push its bound ended once ls-remote confirms it landed ([5d1a3a2](https://github.com/Bomret/superdev/commit/5d1a3a2d5384374b35f05bf5df41cca3cbdc2411))


### Features

* **abandon:** abandon a superdev run with one confirmed, leased teardown ([c9cdf6b](https://github.com/Bomret/superdev/commit/c9cdf6ba3352c7505ea5a5379f2910e510a45467)), closes [#591](https://github.com/Bomret/superdev/issues/591) [#594](https://github.com/Bomret/superdev/issues/594) [#594](https://github.com/Bomret/superdev/issues/594) [#595](https://github.com/Bomret/superdev/issues/595) [#598](https://github.com/Bomret/superdev/issues/598) [#593](https://github.com/Bomret/superdev/issues/593) [#597](https://github.com/Bomret/superdev/issues/597) [#596](https://github.com/Bomret/superdev/issues/596) [#592](https://github.com/Bomret/superdev/issues/592)
* **prototype-push:** push a prototype branch on the operator's yes and delete it with its run ([79c9f40](https://github.com/Bomret/superdev/commit/79c9f40befd423619b1789bd47e955bb005a9364)), closes [#587](https://github.com/Bomret/superdev/issues/587) [#588](https://github.com/Bomret/superdev/issues/588) [#589](https://github.com/Bomret/superdev/issues/589) [#590](https://github.com/Bomret/superdev/issues/590)
* **run-goal-horizons:** name the run goal and lead every cut with its horizon ([aba82bc](https://github.com/Bomret/superdev/commit/aba82bcd641a5e8f8447b20d6775d2fec4c2d207)), closes [#605](https://github.com/Bomret/superdev/issues/605) [#605](https://github.com/Bomret/superdev/issues/605) [#609](https://github.com/Bomret/superdev/issues/609) [#606](https://github.com/Bomret/superdev/issues/606) [#607](https://github.com/Bomret/superdev/issues/607) [#608](https://github.com/Bomret/superdev/issues/608) [#605](https://github.com/Bomret/superdev/issues/605) [#605](https://github.com/Bomret/superdev/issues/605) [#605](https://github.com/Bomret/superdev/issues/605)

# [0.124.0](https://github.com/Bomret/superdev/compare/v0.123.0...v0.124.0) (2026-11-26)


### Features

* **plan-prototype-detour:** recommend a prototype detour in every interview, built in its own worktree ([97377f4](https://github.com/Bomret/superdev/commit/97377f43be7d4de6b1179f311215afb7b2b8f21c)), closes [#582](https://github.com/Bomret/superdev/issues/582) [#582](https://github.com/Bomret/superdev/issues/582)

# [0.123.0](https://github.com/Bomret/superdev/compare/v0.122.0...v0.123.0) (2026-11-25)


### Features

* **shared-anchor:** let several repositories run one feature on one scope anchor ([6d29450](https://github.com/Bomret/superdev/commit/6d294506c3f48bbf8b5e75e27d4a5200b7f1f459)), closes [#566](https://github.com/Bomret/superdev/issues/566) [#566](https://github.com/Bomret/superdev/issues/566)

# [0.122.0](https://github.com/Bomret/superdev/compare/v0.121.0...v0.122.0) (2026-11-25)


### Features

* **commit-convention:** record and follow a repository's commit convention ([1073a87](https://github.com/Bomret/superdev/commit/1073a878de2c5d406f32737245d785914c901295)), closes [#578](https://github.com/Bomret/superdev/issues/578) [#577](https://github.com/Bomret/superdev/issues/577) [#579](https://github.com/Bomret/superdev/issues/579) [#576](https://github.com/Bomret/superdev/issues/576)
* **drift:** report an unterminated fenced code block in the Markdown drift checks read ([#564](https://github.com/Bomret/superdev/issues/564)) ([b5fcd51](https://github.com/Bomret/superdev/commit/b5fcd51507071106d768992553e0d7454f718465)), closes [#563](https://github.com/Bomret/superdev/issues/563) [#562](https://github.com/Bomret/superdev/issues/562)
* **plan:** connect an absorbed triage record to its scope anchor ([#519](https://github.com/Bomret/superdev/issues/519)) ([a7ee741](https://github.com/Bomret/superdev/commit/a7ee74137a190d7da039a75465a0dff43a4d1333)), closes [#518](https://github.com/Bomret/superdev/issues/518) [#517](https://github.com/Bomret/superdev/issues/517)

# [0.121.0](https://github.com/Bomret/superdev/compare/v0.120.0...v0.121.0) (2026-11-24)


### Features

* **setup:** offer to push the configuration to a new or the current branch ([#507](https://github.com/Bomret/superdev/issues/507)) ([242df4c](https://github.com/Bomret/superdev/commit/242df4c6efe5b432c0543dedd82201d14d0ccffa))

# [0.120.0](https://github.com/Bomret/superdev/compare/v0.119.1...v0.120.0) (2026-11-24)


### Bug Fixes

* **implement:** run init reads the claim again before the ledger write ([#504](https://github.com/Bomret/superdev/issues/504)) ([5f40eb6](https://github.com/Bomret/superdev/commit/5f40eb67c64e9d5816fdeaeb09cb6b1995955e20)), closes [#503](https://github.com/Bomret/superdev/issues/503)


### Features

* **implement:** claim the scope anchor, and status skips another person's claim ([#502](https://github.com/Bomret/superdev/issues/502)) ([7281d88](https://github.com/Bomret/superdev/commit/7281d88f66c4f3eab9a535c1964b631ae03e4dc1))
* **ship:** ship waits for the named CI checks and continues on its own ([#494](https://github.com/Bomret/superdev/issues/494)) ([ed0c454](https://github.com/Bomret/superdev/commit/ed0c4547ab4ff37fa0956233e5e44f573956096d))

## [0.119.1](https://github.com/Bomret/superdev/compare/v0.119.0...v0.119.1) (2026-11-24)


### Bug Fixes

* keep a lone quote and CRLF in staged pages, and make the Jira seed ADF-only ([#493](https://github.com/Bomret/superdev/issues/493)) ([36dd454](https://github.com/Bomret/superdev/commit/36dd454df0622a45dd74b0bb8182d9915f14d02a))

# [0.119.0](https://github.com/Bomret/superdev/compare/v0.118.0...v0.119.0) (2026-11-23)


### Bug Fixes

* **publish-kb:** gate on the ledger stage, not git containment ([#473](https://github.com/Bomret/superdev/issues/473)) ([aadf4f1](https://github.com/Bomret/superdev/commit/aadf4f1edf4a475f040be50ff9159b9cadd22a24)), closes [#463](https://github.com/Bomret/superdev/issues/463) [#464](https://github.com/Bomret/superdev/issues/464)


### Features

* **implement:** fix dispatches follow the verify skill, and its Stop runs before its Start ([#472](https://github.com/Bomret/superdev/issues/472)) ([fd96670](https://github.com/Bomret/superdev/commit/fd96670597a6eb49e326ba637779c8f5b3af2840)), closes [#468](https://github.com/Bomret/superdev/issues/468) [#469](https://github.com/Bomret/superdev/issues/469) [#470](https://github.com/Bomret/superdev/issues/470)
* **implement:** observe behavior slices through a repo-local verify skill, and forbid gaming flaky tests ([#461](https://github.com/Bomret/superdev/issues/461)) ([4adbd53](https://github.com/Bomret/superdev/commit/4adbd535bd38d103fdf0357fe57b4d2ffe2ad753)), closes [#457](https://github.com/Bomret/superdev/issues/457) [#455](https://github.com/Bomret/superdev/issues/455) [#458](https://github.com/Bomret/superdev/issues/458) [#454](https://github.com/Bomret/superdev/issues/454) [#456](https://github.com/Bomret/superdev/issues/456)

# [0.118.0](https://github.com/Bomret/superdev/compare/v0.117.0...v0.118.0) (2026-11-23)


### Features

* **plan:** brainstorm and plan offer an inline off-ramp for scopes with no behavior slice ([#451](https://github.com/Bomret/superdev/issues/451)) ([a517442](https://github.com/Bomret/superdev/commit/a517442a39926740613916082964a6436030cd30))

# [0.117.0](https://github.com/Bomret/superdev/compare/v0.116.0...v0.117.0) (2026-11-23)


### Features

* **marketplace:** list the superdev-view mod as its own entry that depends on superdev ([#445](https://github.com/Bomret/superdev/issues/445)) ([6070c3d](https://github.com/Bomret/superdev/commit/6070c3dc81688cf163abc1bd63dd867d85e46345))

# [0.116.0](https://github.com/Bomret/superdev/compare/v0.115.0...v0.116.0) (2026-11-23)


### Features

* **scripts:** --help per verb and subcommand for scope.js, and help plus unknown-argument refusal for the other Node CLIs ([#444](https://github.com/Bomret/superdev/issues/444)) ([324c353](https://github.com/Bomret/superdev/commit/324c353ac88c1adb65a7c8e0a41b70c242522a28))

# [0.115.0](https://github.com/Bomret/superdev/compare/v0.114.1...v0.115.0) (2026-11-23)


### Bug Fixes

* **superdev-view:** assignee line, scan robustness, main tree, stale runs, Minor queue, type check ([b3c0c54](https://github.com/Bomret/superdev/commit/b3c0c54c511b1dd622861f449017b27f578d89c9))


### Features

* **hooks:** superdev sends no operator alert ([#434](https://github.com/Bomret/superdev/issues/434)) ([e4d53d6](https://github.com/Bomret/superdev/commit/e4d53d6d7bc79e9dfc0b3ae8440e10914875f3f1)), closes [#427](https://github.com/Bomret/superdev/issues/427)
* **wrap-up:** ask to delete the scope branch, locally and on the remote ([#436](https://github.com/Bomret/superdev/issues/436)) ([9998ae1](https://github.com/Bomret/superdev/commit/9998ae12445b4300284f336615350d05a69b81aa))

## [0.114.1](https://github.com/Bomret/superdev/compare/v0.114.0...v0.114.1) (2026-11-22)


### Bug Fixes

* **drift:** enforce the sweep's unenforced drift checks and repair run-time prose breaks ([#378](https://github.com/Bomret/superdev/issues/378)) ([71ce8e6](https://github.com/Bomret/superdev/commit/71ce8e6429553acf3fdcafaf065768e5916a548e))
* **drift:** report what drift, invariant-check, and --related passed silently ([#415](https://github.com/Bomret/superdev/issues/415)) ([2963f92](https://github.com/Bomret/superdev/commit/2963f922ffa9d03640ff6eaef6cdc06d06ecf26f))
* **scope:** every remote step uses the configured Remote:, and shipped prose states what the code does ([#404](https://github.com/Bomret/superdev/issues/404)) ([516eb20](https://github.com/Bomret/superdev/commit/516eb2010bd506a41e30a45a19b6df8e2630eb8c)), closes [#369](https://github.com/Bomret/superdev/issues/369) [#3](https://github.com/Bomret/superdev/issues/3)
* **scope:** refuse malformed run-state input, keep ledger writes intact, harden publish-kb and update-check ([#388](https://github.com/Bomret/superdev/issues/388)) ([ba38767](https://github.com/Bomret/superdev/commit/ba38767183190279428e9daf1034878e06c36329))

# [0.114.0](https://github.com/Bomret/superdev/compare/v0.113.2...v0.114.0) (2026-11-21)


### Features

* **hooks:** alert the operator at a blocking stop ([#367](https://github.com/Bomret/superdev/issues/367)) ([c8b7e87](https://github.com/Bomret/superdev/commit/c8b7e87d54a76c777f65cd5ddd6caacc4c0b18e5))


### Performance Improvements

* **review:** warm re-review for every fix cycle and delta review on a repeat invocation ([e4e8b49](https://github.com/Bomret/superdev/commit/e4e8b492a443cf95b90f7148a6d316ed0b93809e)), closes [#366](https://github.com/Bomret/superdev/issues/366) [#365](https://github.com/Bomret/superdev/issues/365) [#364](https://github.com/Bomret/superdev/issues/364) [#363](https://github.com/Bomret/superdev/issues/363) [#367](https://github.com/Bomret/superdev/issues/367)

## [0.113.2](https://github.com/Bomret/superdev/compare/v0.113.1...v0.113.2) (2026-11-21)


### Bug Fixes

* **hooks:** guardrail hooks and their docs claim only what the guards enforce ([3ec1e6f](https://github.com/Bomret/superdev/commit/3ec1e6f8e0f0a4109dcac280884c755e28e70360))

## [0.113.1](https://github.com/Bomret/superdev/compare/v0.113.0...v0.113.1) (2026-11-21)


### Bug Fixes

* shipped superdev paths that fail silently refuse or protect instead ([#353](https://github.com/Bomret/superdev/issues/353)) ([fd738cf](https://github.com/Bomret/superdev/commit/fd738cfc905a0f94b260cb9d20c2b0fd1625a6d3))

# [0.113.0](https://github.com/Bomret/superdev/compare/v0.112.0...v0.113.0) (2026-11-20)


### Features

* **references:** write the plan, review-lens, and doc-pass references as prompt concepts ([e0db844](https://github.com/Bomret/superdev/commit/e0db844cb7333c62764b8ca30c8ce1069ad2ee36)), closes [#327](https://github.com/Bomret/superdev/issues/327)

# [0.112.0](https://github.com/Bomret/superdev/compare/v0.111.0...v0.112.0) (2026-11-20)


### Bug Fixes

* **review:** bring the overlap lens's H1 and opening sentence under the form lens ([#326](https://github.com/Bomret/superdev/issues/326)) ([45c1a8c](https://github.com/Bomret/superdev/commit/45c1a8c226ede46a70b0e02751a59c5c67c38cd5)), closes [#324](https://github.com/Bomret/superdev/issues/324)


### Features

* **references:** write the execution playbooks, run basics, test selection, and DoD ticks as prompt concepts ([#328](https://github.com/Bomret/superdev/issues/328)) ([ad07adb](https://github.com/Bomret/superdev/commit/ad07adbc0a1d2df5f11899f0b6bc1f615c132cbc)), closes [#56](https://github.com/Bomret/superdev/issues/56) [#39](https://github.com/Bomret/superdev/issues/39) [#39](https://github.com/Bomret/superdev/issues/39)
* **review:** reviewers judge prompt prose by controlled-prose sections ([#325](https://github.com/Bomret/superdev/issues/325)) ([c11a4b2](https://github.com/Bomret/superdev/commit/c11a4b2512d7c759c6dc599c47dfd8aa983b952f)), closes [#315](https://github.com/Bomret/superdev/issues/315) [#318](https://github.com/Bomret/superdev/issues/318) [#319](https://github.com/Bomret/superdev/issues/319)

# [0.111.0](https://github.com/Bomret/superdev/compare/v0.110.0...v0.111.0) (2026-11-20)


### Bug Fixes

* **implement:** a subagent waits out a test run Claude Code moves to the background ([#306](https://github.com/Bomret/superdev/issues/306)) ([b6d340b](https://github.com/Bomret/superdev/commit/b6d340b29bf59b63d2ec6ff170e501ba8a2f8ffd))
* **scope:** newline-safe worktree listing and literal path checks at a commit ([d76a7dc](https://github.com/Bomret/superdev/commit/d76a7dcf7077713961aeafd181b8c6c5f1c5c11c)), closes [#277](https://github.com/Bomret/superdev/issues/277) [#264](https://github.com/Bomret/superdev/issues/264)
* **tests:** end the hung upload-pack fixture on Linux; harden the full-suite workflow ([#303](https://github.com/Bomret/superdev/issues/303)) ([5e8f85d](https://github.com/Bomret/superdev/commit/5e8f85d7cf195315b3a0b89b9a977410ada329fc))


### Features

* **plan:** fresh-context slice readiness check, brainstorm intent challenge, overclaiming-check smell ([32daaef](https://github.com/Bomret/superdev/commit/32daaefc4984407adfd3e286b5571721c7671c12))
* **plan:** the design sketch draws the design and states why ([#312](https://github.com/Bomret/superdev/issues/312)) ([3e4be1d](https://github.com/Bomret/superdev/commit/3e4be1d9b029694773417477f63d6265874c3538)), closes [#lt](https://github.com/Bomret/superdev/issues/lt) [#gt](https://github.com/Bomret/superdev/issues/gt)
* **review:** review and document at submitted start ship under carried consent ([#315](https://github.com/Bomret/superdev/issues/315)) ([72db279](https://github.com/Bomret/superdev/commit/72db279c05e23d10d6600067aee559eef5e40fa1))
* **review:** the simplicity review reads prompt prose ([#314](https://github.com/Bomret/superdev/issues/314)) ([6866ae5](https://github.com/Bomret/superdev/commit/6866ae54ddd92bcef7e6a87b04c0a02590b8aac0))

# [0.110.0](https://github.com/Bomret/superdev/compare/v0.109.0...v0.110.0) (2026-11-19)


### Features

* **scope:** read-only verbs decide the scope branch, checkout, lock, candidates, denial, staged pages, and shipped-run route ([#278](https://github.com/Bomret/superdev/issues/278)) ([0ffbe84](https://github.com/Bomret/superdev/commit/0ffbe845a54b7505aef3a378184861ea661d62eb))
* **scope:** section reads and read-only verdict verbs replace prose procedures ([#267](https://github.com/Bomret/superdev/issues/267)) ([e41a6d2](https://github.com/Bomret/superdev/commit/e41a6d262e61e26880d6bfd221672b37263c9c42))

# [0.109.0](https://github.com/Bomret/superdev/compare/v0.108.0...v0.109.0) (2026-11-19)


### Bug Fixes

* **publish-kb:** refuse a scope when git cannot list branches ([#236](https://github.com/Bomret/superdev/issues/236)) ([bab533d](https://github.com/Bomret/superdev/commit/bab533d1f98a8d09a493d0fe84d88396d4e50ee8)), closes [#38](https://github.com/Bomret/superdev/issues/38)
* **review:** merge a moved base at submitted too ([#252](https://github.com/Bomret/superdev/issues/252)) ([bff6976](https://github.com/Bomret/superdev/commit/bff697624dc652b387fbe81c8c269ba9fdde343b)), closes [#249](https://github.com/Bomret/superdev/issues/249)
* **run-tests:** answer --help and refuse an argument the runner does not accept ([3c3fe6e](https://github.com/Bomret/superdev/commit/3c3fe6e766c54bc0d34b362430d7a01c821b2140)), closes [#209](https://github.com/Bomret/superdev/issues/209)
* **superdev-view:** count a Definition-of-Done line by its verdict note ([a7bde5f](https://github.com/Bomret/superdev/commit/a7bde5f31ffe8421bad6fe29b0fa2c7156e06c99)), closes [#185](https://github.com/Bomret/superdev/issues/185)


### Features

* **scope:** read-only verbs grade review windows and fail-to-pass runs ([#254](https://github.com/Bomret/superdev/issues/254)) ([c1a6515](https://github.com/Bomret/superdev/commit/c1a651586172ac444bfc63f6261ce633e8df328c)), closes [#47](https://github.com/Bomret/superdev/issues/47)
* ship takes the full-suite evidence from named CI checks or a local run ([#232](https://github.com/Bomret/superdev/issues/232)) ([e2abbe3](https://github.com/Bomret/superdev/commit/e2abbe38bd1dc6db2f920497f2822a9c96389aa1))


### Performance Improvements

* an attended review fixes without asking, and test runs take their paths from a ref ([#250](https://github.com/Bomret/superdev/issues/250)) ([6365e44](https://github.com/Bomret/superdev/commit/6365e442db062dd2ae70a8e91b7d77dec4e1cbb2))

# [0.108.0](https://github.com/Bomret/superdev/compare/v0.107.5...v0.108.0) (2026-11-18)


### Features

* **chain:** chain commands start their successor, and the offer is removed ([9418f66](https://github.com/Bomret/superdev/commit/9418f66e6275cc197894955b6b19db33d499074c))


### Performance Improvements

* **review:** run the scope review's full suite at the exit alone ([c34555e](https://github.com/Bomret/superdev/commit/c34555e7b58792bd03b7ed3a0015adee14e27960))

## [0.107.5](https://github.com/Bomret/superdev/compare/v0.107.4...v0.107.5) (2026-11-18)


### Performance Improvements

* **run:** draft-ready ship, one state read, leaner test runs, test-only doc skip ([fbe4b97](https://github.com/Bomret/superdev/commit/fbe4b97428843305ac5d1bf57475c40ac940936a))

## [0.107.4](https://github.com/Bomret/superdev/compare/v0.107.3...v0.107.4) (2026-11-17)


### Bug Fixes

* **containment:** read a branch squash-merged onto a moved base as contained ([#192](https://github.com/Bomret/superdev/issues/192)) ([f13a049](https://github.com/Bomret/superdev/commit/f13a0499f6143d26fa8f5bb1cc5e76e3291d8ec3))

## [0.107.3](https://github.com/Bomret/superdev/compare/v0.107.2...v0.107.3) (2026-11-16)


### Bug Fixes

* **references:** settle a Definition-of-Done line by its verdict note ([#191](https://github.com/Bomret/superdev/issues/191)) ([10dd57e](https://github.com/Bomret/superdev/commit/10dd57e69ad1d5d850cdbb21d6df3f90308077fe))

## [0.107.2](https://github.com/Bomret/superdev/compare/v0.107.1...v0.107.2) (2026-11-13)


### Bug Fixes

* **references:** drop the triage number from run-init prose ([ace6b9f](https://github.com/Bomret/superdev/commit/ace6b9fb9337d108f4e892127870df620e711e10)), closes [#509](https://github.com/Bomret/superdev/issues/509)
* **skills:** drop the narration cap and triage numbers from skill prose ([5bbd902](https://github.com/Bomret/superdev/commit/5bbd9029099cfdb1da69e2a6493cc267e5f120a9)), closes [#NNN](https://github.com/Bomret/superdev/issues/NNN)

## [0.107.1](https://github.com/Bomret/superdev/compare/v0.107.0...v0.107.1) (2026-11-12)


### Bug Fixes

* **scope:** close the review findings of the perf range ([#184](https://github.com/Bomret/superdev/issues/184)) ([6918847](https://github.com/Bomret/superdev/commit/691884770cbedabb13d465c37a90c129cfadaac1)), closes [#178](https://github.com/Bomret/superdev/issues/178) [#183](https://github.com/Bomret/superdev/issues/183)


### Performance Improvements

* **prose:** load only the prose each reader applies ([#179](https://github.com/Bomret/superdev/issues/179)) ([a0904b9](https://github.com/Bomret/superdev/commit/a0904b95f56409f26b65967ebd81ee86f9ca7672))
* **review:** start the full suite at review entry and skip repeated fail-to-pass preparation ([#178](https://github.com/Bomret/superdev/issues/178)) ([c1f827c](https://github.com/Bomret/superdev/commit/c1f827cfa5d5a63abff7e8b2b228f3c8977bd28c))
* **run-state:** publish the anchor snapshot once per command ([#180](https://github.com/Bomret/superdev/issues/180)) ([eee028f](https://github.com/Bomret/superdev/commit/eee028fad5c1219baae057cdb8e8df9fd7ccc6a8))
* **scope:** carry a red suite record once a fix cycle repairs its failing files ([#181](https://github.com/Bomret/superdev/issues/181)) ([0e5a767](https://github.com/Bomret/superdev/commit/0e5a76754dfc6a684d93d72051645e7ddf98969c))
* tier by behavior slices, load rare branches on demand, and cut startup and git cost ([#183](https://github.com/Bomret/superdev/issues/183)) ([80316a7](https://github.com/Bomret/superdev/commit/80316a70c0ff9e2d011b7a165cbf17a37a6aec98))
* trim the implement chain's prose, dispatches, and test runs ([#182](https://github.com/Bomret/superdev/issues/182)) ([857c6d7](https://github.com/Bomret/superdev/commit/857c6d78cf7dcc9abad42f52dfd9c4747beaf6bb))

# [0.107.0](https://github.com/Bomret/superdev/compare/v0.106.0...v0.107.0) (2026-11-12)


### Bug Fixes

* **scope:** keep the suite carry across verification.md prose edits and route submit-pr to review when ship's gate would refuse ([a2ea84c](https://github.com/Bomret/superdev/commit/a2ea84c7865aeebdf06948a468f5662cb938b4e6))


### Features

* **implement:** the self-check compares what an item demands with what the work does ([a23e5e4](https://github.com/Bomret/superdev/commit/a23e5e46d1a8a7774a65970d604dfe373538f2ad)), closes [#164](https://github.com/Bomret/superdev/issues/164)
* **scope:** check an anchor's Definition of Done at plan and at scope review ([711a4ef](https://github.com/Bomret/superdev/commit/711a4ef0876eabe35c77837d4762ac03acf1277d))


### Performance Improvements

* **implement:** the implementer's loop runs its test files directly and the focused command once ([a05d349](https://github.com/Bomret/superdev/commit/a05d349d3172af98821a85b068e8e922f176204f))

# [0.106.0](https://github.com/Bomret/superdev/compare/v0.105.0...v0.106.0) (2026-11-11)


### Bug Fixes

* **scope:** disable config-based git hooks in the fail-to-pass worktree ([#150](https://github.com/Bomret/superdev/issues/150)) ([36ef84d](https://github.com/Bomret/superdev/commit/36ef84d9336ec214fd388f7d3b6dc1985743e20c))
* **setup:** disable config-based git hooks on the probe commit ([#156](https://github.com/Bomret/superdev/issues/156)) ([9c41665](https://github.com/Bomret/superdev/commit/9c416653899b60e2d8cd50babb736ab23986c804))


### Features

* **kb:** grow the knowledge base by topic, not by feature ([f5bd32d](https://github.com/Bomret/superdev/commit/f5bd32dc87fc6b55dc091d0add533fdeb34cdad1)), closes [#27](https://github.com/Bomret/superdev/issues/27) [#128](https://github.com/Bomret/superdev/issues/128)

# [0.105.0](https://github.com/Bomret/superdev/compare/v0.104.0...v0.105.0) (2026-11-11)


### Features

* **review:** fix a Minor-only ad-hoc review remainder inline, and warranted cuts join every fix set ([db2585c](https://github.com/Bomret/superdev/commit/db2585cc9aa2cbc32c72e226879e512c7612ef5d)), closes [#145](https://github.com/Bomret/superdev/issues/145) [#147](https://github.com/Bomret/superdev/issues/147) [#48](https://github.com/Bomret/superdev/issues/48) [#10](https://github.com/Bomret/superdev/issues/10) [#146](https://github.com/Bomret/superdev/issues/146)

# [0.104.0](https://github.com/Bomret/superdev/compare/v0.103.0...v0.104.0) (2026-11-11)


### Bug Fixes

* **offer-guard:** read a headless next step only in the last paragraph ([#142](https://github.com/Bomret/superdev/issues/142)) ([b8d8f48](https://github.com/Bomret/superdev/commit/b8d8f48ef851849bf26b88b7cda94089eeddb43d))


### Features

* **hooks:** guardrails without shell parsing ([0d49cb3](https://github.com/Bomret/superdev/commit/0d49cb392941c63d64f266c70ef55894e18436b6))
* **ship:** run a card start without a confirming question ([#141](https://github.com/Bomret/superdev/issues/141)) ([d2d8f09](https://github.com/Bomret/superdev/commit/d2d8f0943b90b5f000dd48f84aede4f368459b58))

# [0.103.0](https://github.com/Bomret/superdev/compare/v0.102.8...v0.103.0) (2026-11-10)


### Features

* **verify-ship:** start wrap-up when every line settles ([ead218c](https://github.com/Bomret/superdev/commit/ead218c4968781fb77bcec397cd6b816d8651b1f))

## [0.102.8](https://github.com/Bomret/superdev/compare/v0.102.7...v0.102.8) (2026-11-10)


### Bug Fixes

* **offer:** offer the next command at every exit of ship and verify-ship ([#119](https://github.com/Bomret/superdev/issues/119)) ([8670760](https://github.com/Bomret/superdev/commit/8670760b70eb43991d011b1d4e69012465f5ab35))
* **run-trace:** record run lines, exit status, paths, and reverts faithfully ([8345b94](https://github.com/Bomret/superdev/commit/8345b944ea4eaa3f338163fda03a263f83a1b10c)), closes [#113](https://github.com/Bomret/superdev/issues/113)

## [0.102.7](https://github.com/Bomret/superdev/compare/v0.102.6...v0.102.7) (2026-11-09)


### Bug Fixes

* **offer-guard:** pass a next command that is the running skill ([#109](https://github.com/Bomret/superdev/issues/109)) ([38a3a5c](https://github.com/Bomret/superdev/commit/38a3a5c52d007364d95c90b3cf84141f732ad2f5))
* **scope:** bound the fail-to-pass control run ([#108](https://github.com/Bomret/superdev/issues/108)) ([712b951](https://github.com/Bomret/superdev/commit/712b951ffdd9f982c4bd3ad8bd9c86ab55cbc40e)), closes [#26](https://github.com/Bomret/superdev/issues/26)

## [0.102.6](https://github.com/Bomret/superdev/compare/v0.102.5...v0.102.6) (2026-11-09)


### Bug Fixes

* **review:** sync the anchor, merge a moved base, and offer before wrap-up ([f084c5b](https://github.com/Bomret/superdev/commit/f084c5bea798e01ca4e43f56e585458bd6572c49))

## [0.102.5](https://github.com/Bomret/superdev/compare/v0.102.4...v0.102.5) (2026-11-06)


### Bug Fixes

* **kb:** stop suggesting ADR summaries in knowledge-base seeds ([#100](https://github.com/Bomret/superdev/issues/100)) ([a2fd92b](https://github.com/Bomret/superdev/commit/a2fd92b6c2ff5b6a156ce430bd174cc0ac19184b))

## [0.102.4](https://github.com/Bomret/superdev/compare/v0.102.3...v0.102.4) (2026-11-06)


### Bug Fixes

* **scope:** prepare every test worktree with the repository's prepare command ([#99](https://github.com/Bomret/superdev/issues/99)) ([f6aff4c](https://github.com/Bomret/superdev/commit/f6aff4c8ef3672bd51b1ddf65011651956defbf2))

## [0.102.3](https://github.com/Bomret/superdev/compare/v0.102.2...v0.102.3) (2026-11-06)


### Bug Fixes

* **adr:** renumber the test-focused ADR to 0217 ([#87](https://github.com/Bomret/superdev/issues/87)) ([853c2a9](https://github.com/Bomret/superdev/commit/853c2a9ae413e3a50c3e93ac51fa898610506977))
* **document:** run the reader test on every doc pass, staged pages included ([9b7674e](https://github.com/Bomret/superdev/commit/9b7674e5cbca3c541ac5f6465efc899553cc6a7a))
* **trace:** every trace line refreshes the run lock ([b838345](https://github.com/Bomret/superdev/commit/b83834574430a7332d6a0e30998adf385f857b46)), closes [#97](https://github.com/Bomret/superdev/issues/97)

## [0.102.2](https://github.com/Bomret/superdev/compare/v0.102.1...v0.102.2) (2026-11-03)


### Bug Fixes

* **hooks:** hold a next step named without its Next heading ([#86](https://github.com/Bomret/superdev/issues/86)) ([9107cdc](https://github.com/Bomret/superdev/commit/9107cdce8c17aed2d7712ecf0dc2044860b8e2e6))
* **scope:** refuse a whitespace-joined path list in test focused ([#82](https://github.com/Bomret/superdev/issues/82)) ([b21ea82](https://github.com/Bomret/superdev/commit/b21ea82ac68af79cd97719501e212bc8d3a6e2ec))
* **status:** print the report's notes and backlog as markdown tables ([#85](https://github.com/Bomret/superdev/issues/85)) ([717d1fe](https://github.com/Bomret/superdev/commit/717d1fef579645ba1b19c7db0e3a567ec8683598))

## [0.102.1](https://github.com/Bomret/superdev/compare/v0.102.0...v0.102.1) (2026-11-03)


### Bug Fixes

* **adr:** renumber the fail-to-pass control ADR to 0215 ([#84](https://github.com/Bomret/superdev/issues/84)) ([f5db6ae](https://github.com/Bomret/superdev/commit/f5db6aee84194e53b6a76d437c2bd228b33fd877)), closes [#79](https://github.com/Bomret/superdev/issues/79) [#81](https://github.com/Bomret/superdev/issues/81) [#81](https://github.com/Bomret/superdev/issues/81)

# [0.102.0](https://github.com/Bomret/superdev/compare/v0.101.1...v0.102.0) (2026-11-03)


### Bug Fixes

* **references:** keep the review's integration bar out of the next step's brief ([#83](https://github.com/Bomret/superdev/issues/83)) ([c38cdbb](https://github.com/Bomret/superdev/commit/c38cdbb2818ec1b5f9505603ec45cb61f99b5cb3))


### Features

* **scope:** reuse a traced passing run as the fail-to-pass control ([#81](https://github.com/Bomret/superdev/issues/81)) ([cc3f6bc](https://github.com/Bomret/superdev/commit/cc3f6bcfdf05da7e58c45b67f9e0542031e6e9da))

## [0.101.1](https://github.com/Bomret/superdev/compare/v0.101.0...v0.101.1) (2026-11-03)


### Bug Fixes

* **references:** a GitHub create rejects an unassignable login ([#79](https://github.com/Bomret/superdev/issues/79)) ([0b311d5](https://github.com/Bomret/superdev/commit/0b311d570a1a4d4ad10a2e2f33979485dfef3af7))
* **references:** make the Forgejo and Confluence read templates work with Windows jq ([#80](https://github.com/Bomret/superdev/issues/80)) ([e2dfffa](https://github.com/Bomret/superdev/commit/e2dfffa066242026aa595af33fed915da91c62fd))

# [0.101.0](https://github.com/Bomret/superdev/compare/v0.100.0...v0.101.0) (2026-11-03)


### Bug Fixes

* **skills:** ask the extra confirmation in ship only ([#78](https://github.com/Bomret/superdev/issues/78)) ([8c8dc5e](https://github.com/Bomret/superdev/commit/8c8dc5e6ce0d9827172a32fb6a4acfee52b39abd))


### Features

* **kb:** add a GitHub repo wiki knowledge-base seed ([#76](https://github.com/Bomret/superdev/issues/76)) ([1b21f95](https://github.com/Bomret/superdev/commit/1b21f955a6930351dd346b26d2aea5cc4d197dcb)), closes [github-wiki-#only](https://github.com/github-wiki-/issues/only)

# [0.100.0](https://github.com/Bomret/superdev/compare/v0.99.3...v0.100.0) (2026-11-03)


### Features

* **hooks:** hold a Next block that skipped the offer ([836e9a4](https://github.com/Bomret/superdev/commit/836e9a4e89ee7eb00ed80d4507b89be2f21a7e25))

## [0.99.3](https://github.com/Bomret/superdev/compare/v0.99.2...v0.99.3) (2026-11-02)


### Bug Fixes

* **drift:** count only JavaScript under tests/ as superdev test files ([#64](https://github.com/Bomret/superdev/issues/64)) ([5f2b80a](https://github.com/Bomret/superdev/commit/5f2b80a587a16e369214d2d1aadaa02d2fe7b5d1))

## [0.99.2](https://github.com/Bomret/superdev/compare/v0.99.1...v0.99.2) (2026-11-02)


### Bug Fixes

* **scope:** open refuses cleanly on an unreadable run lock or ledger ([ba6fb5a](https://github.com/Bomret/superdev/commit/ba6fb5a99ff155b00c5600437378da8cd97ec337))

## [0.99.1](https://codeberg.org/bomret/superdev/compare/v0.99.0...v0.99.1) (2026-11-02)


### Bug Fixes

* **references:** read the Forgejo label id from tea's index field ([2eed7b8](https://codeberg.org/bomret/superdev/commit/2eed7b855ccd4092eb2c71402cd717dc11a34093))

# [0.99.0](https://codeberg.org/bomret/superdev/compare/v0.98.2...v0.99.0) (2026-11-02)


### Features

* **publish-kb:** convert fenced code to a Confluence code macro ([#1514](https://codeberg.org/bomret/superdev/issues/1514)) ([9bec43a](https://codeberg.org/bomret/superdev/commit/9bec43a067be3ae41dce8e82800d296970387c84))

## [0.98.2](https://codeberg.org/bomret/superdev/compare/v0.98.1...v0.98.2) (2026-11-01)


### Bug Fixes

* **review:** close the full tier's per-slice review gaps ([121fb52](https://codeberg.org/bomret/superdev/commit/121fb526ab2d731c21df4dd32307334d48eb6250))

## [0.98.1](https://codeberg.org/bomret/superdev/compare/v0.98.0...v0.98.1) (2026-11-01)


### Bug Fixes

* **plan:** rewrite criterion tags through a scope.js dod-tags verb ([b8fd87b](https://codeberg.org/bomret/superdev/commit/b8fd87b606335b733e58c56cfe2f32e4577d0cdc))

# [0.98.0](https://codeberg.org/bomret/superdev/compare/v0.97.2...v0.98.0) (2026-11-01)


### Bug Fixes

* **ledger-guard:** refuse a shell delete of a run's ledger or run trace ([#1499](https://codeberg.org/bomret/superdev/issues/1499)) ([43a32ad](https://codeberg.org/bomret/superdev/commit/43a32ade2a36fc8b4502e09761c13cb89a88539f))
* **scope:** hand piped input to every verb that reads it ([#1492](https://codeberg.org/bomret/superdev/issues/1492)) ([bbb9218](https://codeberg.org/bomret/superdev/commit/bbb92180bfd98560bc885144e482ee199d90b359))


### Features

* **intent:** give intent findings durable ids that follow-up scopes cite ([#1500](https://codeberg.org/bomret/superdev/issues/1500)) ([ee27179](https://codeberg.org/bomret/superdev/commit/ee27179e958a38d8bef1a7f63c3b1769055fb23c))

## [0.97.2](https://codeberg.org/bomret/superdev/compare/v0.97.1...v0.97.2) (2026-11-01)


### Bug Fixes

* **references:** re-read the offer section at the review and implement exits ([#1490](https://codeberg.org/bomret/superdev/issues/1490)) ([7387446](https://codeberg.org/bomret/superdev/commit/7387446b2e65595dcea22dbd7c862e3ede783591))
* **tests:** survive an absent or empty uploadpack.pid in the hung-remote case ([#1489](https://codeberg.org/bomret/superdev/issues/1489)) ([72efab1](https://codeberg.org/bomret/superdev/commit/72efab167514f87404f461f42a859185b45b8f1d))

## [0.97.1](https://codeberg.org/bomret/superdev/compare/v0.97.0...v0.97.1) (2026-11-01)


### Bug Fixes

* **bash-command:** read a command/builtin chain in linear time ([#1487](https://codeberg.org/bomret/superdev/issues/1487)) ([5ce9697](https://codeberg.org/bomret/superdev/commit/5ce969745430c7585bde61571304340013a7ee52))
* **merge-guard:** deny quoting nested past the scan depth and eval-removed quote runs ([#1485](https://codeberg.org/bomret/superdev/issues/1485)) ([632c579](https://codeberg.org/bomret/superdev/commit/632c579ec0d9dd35261a8a0c6671e6b2f1ff90df))

# [0.97.0](https://codeberg.org/bomret/superdev/compare/v0.96.0...v0.97.0) (2026-10-31)


### Bug Fixes

* **scope:** stage set closed sends no run-state ref ([#1484](https://codeberg.org/bomret/superdev/issues/1484)) ([6de579d](https://codeberg.org/bomret/superdev/commit/6de579da05a3ca7ee9844fe4a4bb30f9e0f6b022))


### Features

* **plugin:** read operator settings from info.json, not SUPERDEV_ environment variables ([#1483](https://codeberg.org/bomret/superdev/issues/1483)) ([b89ad87](https://codeberg.org/bomret/superdev/commit/b89ad87e9e9767dfe384b788642b9e491be5ab4e))
* **status:** print the run ledger as a markdown table ([#1482](https://codeberg.org/bomret/superdev/issues/1482)) ([762ef5d](https://codeberg.org/bomret/superdev/commit/762ef5d1189fae08133d25920f288d1ff939fc18))

# [0.96.0](https://codeberg.org/bomret/superdev/compare/v0.95.0...v0.96.0) (2026-10-30)


### Features

* **dod-ticks:** tick the scope anchor from the review on ([#1479](https://codeberg.org/bomret/superdev/issues/1479)) ([09f13b7](https://codeberg.org/bomret/superdev/commit/09f13b7c0f2060559e782fb62e6427c9f8bf1878))

# [0.95.0](https://codeberg.org/bomret/superdev/compare/v0.94.0...v0.95.0) (2026-10-30)


### Features

* **scope-mode:** split scope-mode by job, shorten reports, add an implementer self-check ([#1473](https://codeberg.org/bomret/superdev/issues/1473)) ([8f96ed8](https://codeberg.org/bomret/superdev/commit/8f96ed804acc55cbbbfa8d2c6d2cfa0b3c869df4))

# [0.94.0](https://codeberg.org/bomret/superdev/compare/v0.93.0...v0.94.0) (2026-10-30)


### Features

* **run-state:** keep run state on the git ref refs/superdev/<scope> ([#1464](https://codeberg.org/bomret/superdev/issues/1464)) ([fe4f188](https://codeberg.org/bomret/superdev/commit/fe4f18842e87bded2e4115d9a1177d90272b48b7))

# [0.93.0](https://codeberg.org/bomret/superdev/compare/v0.92.0...v0.93.0) (2026-10-30)


### Features

* **offer:** put up the New task card first, and offer from a session-started command ([#1463](https://codeberg.org/bomret/superdev/issues/1463)) ([fdebf3d](https://codeberg.org/bomret/superdev/commit/fdebf3dea46cf206cc1e1e6145949c0fc9763313))
* **plan:** name the seeding intent record on the scope anchor ([#1461](https://codeberg.org/bomret/superdev/issues/1461)) ([1fc89b1](https://codeberg.org/bomret/superdev/commit/1fc89b16f749d866e61f28eda7ee3652ccd56a29))

# [0.92.0](https://codeberg.org/bomret/superdev/compare/v0.91.0...v0.92.0) (2026-10-29)


### Bug Fixes

* **status:** drop the likely resolved bucket from the backlog survey ([#1449](https://codeberg.org/bomret/superdev/issues/1449)) ([8c00a8b](https://codeberg.org/bomret/superdev/commit/8c00a8b58f994e292462b9f0f7e181029f3c13c4))


### Features

* **intent-records:** a ready intent lives in the slice store as an intent record ([#1450](https://codeberg.org/bomret/superdev/issues/1450)) ([3f18722](https://codeberg.org/bomret/superdev/commit/3f1872209a73af76900d240603bf2c8a302a4b97)), closes [#1445](https://codeberg.org/bomret/superdev/issues/1445) [#1446](https://codeberg.org/bomret/superdev/issues/1446) [#1447](https://codeberg.org/bomret/superdev/issues/1447) [#1445](https://codeberg.org/bomret/superdev/issues/1445) [#1445](https://codeberg.org/bomret/superdev/issues/1445) [#1445](https://codeberg.org/bomret/superdev/issues/1445) [#1447](https://codeberg.org/bomret/superdev/issues/1447) [#1447](https://codeberg.org/bomret/superdev/issues/1447) [#920](https://codeberg.org/bomret/superdev/issues/920) [#1447](https://codeberg.org/bomret/superdev/issues/1447) [#1446](https://codeberg.org/bomret/superdev/issues/1446) [#1446](https://codeberg.org/bomret/superdev/issues/1446) [#1446](https://codeberg.org/bomret/superdev/issues/1446)

# [0.91.0](https://codeberg.org/bomret/superdev/compare/v0.90.2...v0.91.0) (2026-10-29)


### Features

* **seeds:** a Forgejo wiki knowledge-base seed ([#1443](https://codeberg.org/bomret/superdev/issues/1443)) ([76bb26b](https://codeberg.org/bomret/superdev/commit/76bb26bb260fb00ead2f8cbf079deaa9d19acf4f))

## [0.90.2](https://codeberg.org/bomret/superdev/compare/v0.90.1...v0.90.2) (2026-10-29)


### Bug Fixes

* **seeds:** strip status labels before a store closes an issue ([#1439](https://codeberg.org/bomret/superdev/issues/1439)) ([25546e8](https://codeberg.org/bomret/superdev/commit/25546e8e6627edbb03ec1c9c26d33515474f5b59))

## [0.90.1](https://codeberg.org/bomret/superdev/compare/v0.90.0...v0.90.1) (2026-10-29)


### Bug Fixes

* **seeds:** Confluence find refuses absence read by an anonymous user ([#1438](https://codeberg.org/bomret/superdev/issues/1438)) ([69aa4a3](https://codeberg.org/bomret/superdev/commit/69aa4a3d14cf3c75d8909cef6cce113548e8392d))

# [0.90.0](https://codeberg.org/bomret/superdev/compare/v0.89.0...v0.90.0) (2026-10-28)


### Features

* **review:** mark a behaviour-preserving change unclosable, and record no review verdict in the run trace ([#1437](https://codeberg.org/bomret/superdev/issues/1437)) ([55a8608](https://codeberg.org/bomret/superdev/commit/55a8608cccb0d548e261e46fdcf4a4063984bfbc))
* **seeds:** fit the Jira and Confluence seeds to real projects ([#1436](https://codeberg.org/bomret/superdev/issues/1436)) ([1abe3ed](https://codeberg.org/bomret/superdev/commit/1abe3edb4f6cfb3530fc1719e02ee6c1b4724643))
* **ship:** take the focused carry before refusing a post-review delta ([#1424](https://codeberg.org/bomret/superdev/issues/1424)) ([2fad75e](https://codeberg.org/bomret/superdev/commit/2fad75e04ce908d9106e7051303794a7bf65b167))

# [0.89.0](https://codeberg.org/bomret/superdev/compare/v0.88.1...v0.89.0) (2026-10-28)


### Features

* **review:** an unclosable Pass-to-pass finding takes the escape at once ([#1422](https://codeberg.org/bomret/superdev/issues/1422)) ([50710a3](https://codeberg.org/bomret/superdev/commit/50710a380af27d14d721a588495422835e0b83ab))

## [0.88.1](https://codeberg.org/bomret/superdev/compare/v0.88.0...v0.88.1) (2026-10-28)


### Bug Fixes

* **tests:** re-measure a linear-time pair that reads over its ceiling ([#1417](https://codeberg.org/bomret/superdev/issues/1417)) ([0370838](https://codeberg.org/bomret/superdev/commit/03708388beda19f70ace7aa17a257d4cb7a46022))

# [0.88.0](https://codeberg.org/bomret/superdev/compare/v0.87.1...v0.88.0) (2026-10-26)


### Bug Fixes

* **plan:** stage no knowledge-base page at plan time ([#1406](https://codeberg.org/bomret/superdev/issues/1406)) ([6efa372](https://codeberg.org/bomret/superdev/commit/6efa372e011954197523d9b4c6b5314ce7ae94e5))
* **review:** land the suite-after-review commits [#1407](https://codeberg.org/bomret/superdev/issues/1407) merged without ([#1408](https://codeberg.org/bomret/superdev/issues/1408)) ([e7e9951](https://codeberg.org/bomret/superdev/commit/e7e9951588fe7f4d1b6c048816fc2db434c4cbc0))


### Features

* **review:** run the full suite once per scope, after review comes back clean ([#1407](https://codeberg.org/bomret/superdev/issues/1407)) ([347d246](https://codeberg.org/bomret/superdev/commit/347d246e2b7e441071747e10d346751bfa0426f9)), closes [#1401](https://codeberg.org/bomret/superdev/issues/1401) [#1404](https://codeberg.org/bomret/superdev/issues/1404) [#1402](https://codeberg.org/bomret/superdev/issues/1402) [#1403](https://codeberg.org/bomret/superdev/issues/1403) [#1404](https://codeberg.org/bomret/superdev/issues/1404) [#1404](https://codeberg.org/bomret/superdev/issues/1404) [#1404](https://codeberg.org/bomret/superdev/issues/1404) [#1404](https://codeberg.org/bomret/superdev/issues/1404) [#1404](https://codeberg.org/bomret/superdev/issues/1404) [#1402](https://codeberg.org/bomret/superdev/issues/1402) [#1402](https://codeberg.org/bomret/superdev/issues/1402) [#1402](https://codeberg.org/bomret/superdev/issues/1402) [#1402](https://codeberg.org/bomret/superdev/issues/1402) [#1402](https://codeberg.org/bomret/superdev/issues/1402) [#1402](https://codeberg.org/bomret/superdev/issues/1402) [#1402](https://codeberg.org/bomret/superdev/issues/1402) [#1403](https://codeberg.org/bomret/superdev/issues/1403) [#1404](https://codeberg.org/bomret/superdev/issues/1404) [#1402](https://codeberg.org/bomret/superdev/issues/1402)

## [0.87.1](https://codeberg.org/bomret/superdev/compare/v0.87.0...v0.87.1) (2026-10-25)


### Bug Fixes

* **scope-prune:** reap a closed run root whose slicetrees dir is empty ([#1379](https://codeberg.org/bomret/superdev/issues/1379)) ([9ee3637](https://codeberg.org/bomret/superdev/commit/9ee3637d145cd81058885f066c5e6cd8b2d6f1c6))

# [0.87.0](https://codeberg.org/bomret/superdev/compare/v0.86.0...v0.87.0) (2026-10-24)


### Features

* **chain:** run no tests after review, and none in setup ([#1378](https://codeberg.org/bomret/superdev/issues/1378)) ([0cd7f6f](https://codeberg.org/bomret/superdev/commit/0cd7f6f82f135d37b486d1e5862d4fad26a4a397))
* **skills:** write listed skill files as prompt concepts, piloting review and verify-ship ([e21bab3](https://codeberg.org/bomret/superdev/commit/e21bab385bd0a98ecd86f6b47f990c1e95f30d45))

# [0.86.0](https://codeberg.org/bomret/superdev/compare/v0.85.1...v0.86.0) (2026-10-24)


### Bug Fixes

* **status:** survey closed anchors and every snapshot stage ([b337c73](https://codeberg.org/bomret/superdev/commit/b337c73832dc1d8b1175b37fa9c2e7eeb9f4327b))
* **test-evidence:** record the exact-tip run, and name a test file by its stem ([2e1470b](https://codeberg.org/bomret/superdev/commit/2e1470bd4c667ded104e3a9d9a6a6c2495d6b1cc))


### Features

* **plan:** slim plan and brainstorm, and open a plan run through one verb ([#1365](https://codeberg.org/bomret/superdev/issues/1365)) ([34871d5](https://codeberg.org/bomret/superdev/commit/34871d5d2a7e091d6bf746b8e99b6248df8c7d31))
* **test-evidence:** run any fail-to-pass command, and record it for the reviewer ([#1367](https://codeberg.org/bomret/superdev/issues/1367)) ([36b3e0b](https://codeberg.org/bomret/superdev/commit/36b3e0b801b57c22bcce76343a43fd495482ca0b))

## [0.85.1](https://codeberg.org/bomret/superdev/compare/v0.85.0...v0.85.1) (2026-10-24)


### Bug Fixes

* **offer:** propose the new session as a card ([#1364](https://codeberg.org/bomret/superdev/issues/1364)) ([c50b8d0](https://codeberg.org/bomret/superdev/commit/c50b8d03c4335af563120f844f692d010a39d9fb))

# [0.85.0](https://codeberg.org/bomret/superdev/compare/v0.84.0...v0.85.0) (2026-10-24)


### Features

* **test-evidence:** implementers prove their change, the controller runs only suite gates ([#1363](https://codeberg.org/bomret/superdev/issues/1363)) ([244383c](https://codeberg.org/bomret/superdev/commit/244383c2b80221133fcd855f3dee2475bdc614cd))

# [0.84.0](https://codeberg.org/bomret/superdev/compare/v0.83.0...v0.84.0) (2026-10-24)


### Bug Fixes

* **implementer:** run a step's test file where the focused command repeats the full one ([#1359](https://codeberg.org/bomret/superdev/issues/1359)) ([9446ccb](https://codeberg.org/bomret/superdev/commit/9446ccbd9827a0ea47fa76067def6dd4a55c4ed0)), closes [#1358](https://codeberg.org/bomret/superdev/issues/1358) [#1358](https://codeberg.org/bomret/superdev/issues/1358)
* **implement:** implementers run only their own tests, slice reviews run none ([#1358](https://codeberg.org/bomret/superdev/issues/1358)) ([5538b0d](https://codeberg.org/bomret/superdev/commit/5538b0dc30c36ff7e7a9a09f251c1ce29fb1f538))
* **review:** hand final-reviewer a focused run on an ad-hoc range ([#1361](https://codeberg.org/bomret/superdev/issues/1361)) ([c35fb47](https://codeberg.org/bomret/superdev/commit/c35fb472f09a8fb096cbefc49d6584dd07219e8d)), closes [#1358](https://codeberg.org/bomret/superdev/issues/1358) [#1359](https://codeberg.org/bomret/superdev/issues/1359) [#1360](https://codeberg.org/bomret/superdev/issues/1360)


### Features

* **hooks:** refuse a dispatched implementer's full-suite run ([#1360](https://codeberg.org/bomret/superdev/issues/1360)) ([2d20327](https://codeberg.org/bomret/superdev/commit/2d203278f8a45a896714df48274665be7136ffd7))
* **offer:** recommend a new session where the desktop app can start one ([#1357](https://codeberg.org/bomret/superdev/issues/1357)) ([71a5a40](https://codeberg.org/bomret/superdev/commit/71a5a404d83a5f990daedca6d5017360ef4bbc25)), closes [#1347](https://codeberg.org/bomret/superdev/issues/1347) [#1350](https://codeberg.org/bomret/superdev/issues/1350) [#1349](https://codeberg.org/bomret/superdev/issues/1349) [#1351](https://codeberg.org/bomret/superdev/issues/1351) [#1349](https://codeberg.org/bomret/superdev/issues/1349) [#1349](https://codeberg.org/bomret/superdev/issues/1349) [#1349](https://codeberg.org/bomret/superdev/issues/1349) [#1349](https://codeberg.org/bomret/superdev/issues/1349) [#1349](https://codeberg.org/bomret/superdev/issues/1349) [#1349](https://codeberg.org/bomret/superdev/issues/1349) [#1349](https://codeberg.org/bomret/superdev/issues/1349) [#1349](https://codeberg.org/bomret/superdev/issues/1349) [#1351](https://codeberg.org/bomret/superdev/issues/1351) [#1351](https://codeberg.org/bomret/superdev/issues/1351) [#1349](https://codeberg.org/bomret/superdev/issues/1349) [#1350](https://codeberg.org/bomret/superdev/issues/1350) [#1349](https://codeberg.org/bomret/superdev/issues/1349)
* **suite:** a scope pays fewer test-suite runs ([#1362](https://codeberg.org/bomret/superdev/issues/1362)) ([746f976](https://codeberg.org/bomret/superdev/commit/746f97673021e0ab6af13e0d94f7eb7a66f8cc28))
* **superdev-view:** show the repo path without .superdev ([#1279](https://codeberg.org/bomret/superdev/issues/1279)) ([a746440](https://codeberg.org/bomret/superdev/commit/a7464403e4ce5751dec3edf6709cabaa5635c12d))

# [0.83.0](https://codeberg.org/bomret/superdev/compare/v0.82.1...v0.83.0) (2026-10-23)


### Features

* **implement:** batch Minor findings into one sweep and continue fix cycles warm ([#1352](https://codeberg.org/bomret/superdev/issues/1352)) ([7749dd6](https://codeberg.org/bomret/superdev/commit/7749dd6cea4a5dc8c3edb7d70c016150845151e8))

## [0.82.1](https://codeberg.org/bomret/superdev/compare/v0.82.0...v0.82.1) (2026-10-23)


### Bug Fixes

* **run-tests:** a .md name selects a suite only in an anchored path ([58038d8](https://codeberg.org/bomret/superdev/commit/58038d8f3e49e94a71bda46292b42a0684d374b9))
* **run-tests:** a bare relative directory literal names no repo directory ([a2119a7](https://codeberg.org/bomret/superdev/commit/a2119a75eadb35eacf3ace3e3531a3dfc39dc6ff))
* **run-tests:** narrow --related selection for release tooling and markdown citations ([4d33f99](https://codeberg.org/bomret/superdev/commit/4d33f9939f3bc0b29413b6ab6a0ea86dda5f2e86))

# [0.82.0](https://codeberg.org/bomret/superdev/compare/v0.81.0...v0.82.0) (2026-10-23)


### Features

* **publish-kb:** link flat-wiki pages from their parent ([bf1aaee](https://codeberg.org/bomret/superdev/commit/bf1aaee605b61e3d042a05b9f3c2acffbac688ab))

# [0.81.0](https://codeberg.org/bomret/superdev/compare/v0.80.0...v0.81.0) (2026-10-23)


### Bug Fixes

* **release:** take the Codeberg token from FORGEJO_TOKEN when GITEA_TOKEN is unset ([#1333](https://codeberg.org/bomret/superdev/issues/1333)) ([606f245](https://codeberg.org/bomret/superdev/commit/606f2455b73c3c12099885fc76cd4d61fcef5967))


### Features

* **skills:** remove the profile and prose-check commands ([#1332](https://codeberg.org/bomret/superdev/issues/1332)) ([ca171df](https://codeberg.org/bomret/superdev/commit/ca171df191b5ba2bb292292c9b8dd0d0f3eec12b))

# [0.80.0](https://codeberg.org/bomret/superdev/compare/v0.79.0...v0.80.0) (2026-10-23)


### Features

* **plan:** push the scope branch at the end of every plan run ([1b86962](https://codeberg.org/bomret/superdev/commit/1b869629adfe4254c83045dee25bd3d8739162eb))

# [0.79.0](https://codeberg.org/bomret/superdev/compare/v0.78.0...v0.79.0) (2026-10-23)


### Bug Fixes

* **adr:** renumber the tests-through-node ADR from 0162 to 0166 ([#1294](https://codeberg.org/bomret/superdev/issues/1294)) ([008f3a7](https://codeberg.org/bomret/superdev/commit/008f3a70f9e1b5ca2d3b3b5221314f9571c2c0e4)), closes [tests-throu#node](https://codeberg.org/tests-throu/issues/node)
* **run-tests:** stop fixture joins and shared basenames from selecting suites ([#1314](https://codeberg.org/bomret/superdev/issues/1314)) ([d9fd476](https://codeberg.org/bomret/superdev/commit/d9fd4768930278b732805e16769928d75f8f159a))


### Features

* **review:** judge prompt-concept overlap by rule equivalence ([#1313](https://codeberg.org/bomret/superdev/issues/1313)) ([599f58b](https://codeberg.org/bomret/superdev/commit/599f58b7a8c3d8acfbc5f946b052bd2209588226))
* **review:** resolve a top-level path as no argument ([#1312](https://codeberg.org/bomret/superdev/issues/1312)) ([d045b0e](https://codeberg.org/bomret/superdev/commit/d045b0ef3e6b831b0b50dc8f7bbe36a0b9a66d4b))
* **status:** carry the backlog survey and read run liveness ([#1284](https://codeberg.org/bomret/superdev/issues/1284)) ([9d841fe](https://codeberg.org/bomret/superdev/commit/9d841fea7ca93fb615b55314229041890149e380))

# [0.78.0](https://codeberg.org/bomret/superdev/compare/v0.77.0...v0.78.0) (2026-10-21)


### Features

* **review-tests:** audit test gaps beside test cost ([#1276](https://codeberg.org/bomret/superdev/issues/1276)) ([f6c0079](https://codeberg.org/bomret/superdev/commit/f6c00798ea4d5d24a4cef8a5d0fdb4454b821a4b))

# [0.77.0](https://codeberg.org/bomret/superdev/compare/v0.76.0...v0.77.0) (2026-10-20)


### Bug Fixes

* **scope:** the fail-to-pass suite's bound checks hold under load ([#1271](https://codeberg.org/bomret/superdev/issues/1271)) ([f21ac0a](https://codeberg.org/bomret/superdev/commit/f21ac0aa7ef8a3ed8ffc5f8532bbe0d3c9204a07))


### Features

* **setup:** store and show the assignee's display name ([#1269](https://codeberg.org/bomret/superdev/issues/1269)) ([c1075a9](https://codeberg.org/bomret/superdev/commit/c1075a9163fd13829226565af3d07cfded47dfae))

# [0.76.0](https://codeberg.org/bomret/superdev/compare/v0.75.1...v0.76.0) (2026-10-18)


### Features

* **review:** settle docs-tagged Definition-of-Done criteria in the doc pass ([#1251](https://codeberg.org/bomret/superdev/issues/1251)) ([7666607](https://codeberg.org/bomret/superdev/commit/7666607967bc55d832e637b1cceff7e062251e3f))

## [0.75.1](https://codeberg.org/bomret/superdev/compare/v0.75.0...v0.75.1) (2026-10-17)


### Bug Fixes

* **hooks:** merge-guard denies integrations behind wrapper value options and inline aliases over guarded verbs ([#1239](https://codeberg.org/bomret/superdev/issues/1239)) ([629a305](https://codeberg.org/bomret/superdev/commit/629a3052344c73aa97379f4ace5ca2618a483813))
* **hooks:** run-trace reads wrappers, directories, git options, and words the way bash does ([#1243](https://codeberg.org/bomret/superdev/issues/1243)) ([e8b7be4](https://codeberg.org/bomret/superdev/commit/e8b7be46cbcc7f384ae9f1d0d318b22f4e973330))
* **hooks:** run-trace resolves Bash commands from their starting directory and records no run for reading commands ([#1231](https://codeberg.org/bomret/superdev/issues/1231)) ([6311f95](https://codeberg.org/bomret/superdev/commit/6311f95ebfa03aba3ea5d8a9febe899fd2ae883b))

# [0.75.0](https://codeberg.org/bomret/superdev/compare/v0.74.1...v0.75.0) (2026-10-16)


### Bug Fixes

* **jira:** write Blocks links with the blocker as inwardIssue ([#1222](https://codeberg.org/bomret/superdev/issues/1222)) ([f97dd24](https://codeberg.org/bomret/superdev/commit/f97dd248a0cee006ba2388d83953da686d9d4d0b))


### Features

* **skills:** every chain command offers to start its successor ([#1221](https://codeberg.org/bomret/superdev/issues/1221)) ([9e47f5e](https://codeberg.org/bomret/superdev/commit/9e47f5e736f29ec749f4aabf464f5625b91c58a7))


### Performance Improvements

* **plan:** dispatch derive mode in the background with no Definition of Done ([#1220](https://codeberg.org/bomret/superdev/issues/1220)) ([d612211](https://codeberg.org/bomret/superdev/commit/d6122117b8fa0d39a8838142a6ef2be7cd07a182))

## [0.74.1](https://codeberg.org/bomret/superdev/compare/v0.74.0...v0.74.1) (2026-10-15)


### Bug Fixes

* **verification:** class only the drift selftest and contract tables as test paths ([#1208](https://codeberg.org/bomret/superdev/issues/1208)) ([e07cc3a](https://codeberg.org/bomret/superdev/commit/e07cc3aa4de5a4179873975e74caca19195cb5b7)), closes [#1156](https://codeberg.org/bomret/superdev/issues/1156) [#1156](https://codeberg.org/bomret/superdev/issues/1156) [#1132](https://codeberg.org/bomret/superdev/issues/1132) [#1206](https://codeberg.org/bomret/superdev/issues/1206)


### Performance Improvements

* **hooks:** slice merges run no test suite ([#1209](https://codeberg.org/bomret/superdev/issues/1209)) ([ea80487](https://codeberg.org/bomret/superdev/commit/ea80487cfc019b5644c19340f484290b630be7b8))

# [0.74.0](https://codeberg.org/bomret/superdev/compare/v0.73.0...v0.74.0) (2026-10-15)


### Bug Fixes

* **adr:** renumber the duplicate maintainer-documents ADR 0150 to 0156 ([#1207](https://codeberg.org/bomret/superdev/issues/1207)) ([95e801f](https://codeberg.org/bomret/superdev/commit/95e801f36d9cbd14166d3153ba596d4680275e24))
* **implement:** let the operator name the slices that fix a red base gate ([ee39ad3](https://codeberg.org/bomret/superdev/commit/ee39ad35122bd20f8fbfbb28148c713ddd71c936))


### Features

* **drift:** fail the test run when two maintainer documents disagree on one fact ([#1188](https://codeberg.org/bomret/superdev/issues/1188)) ([ddcf1bd](https://codeberg.org/bomret/superdev/commit/ddcf1bdaed1f7d272143bde9d0386141de60fb3b)), closes [#1136](https://codeberg.org/bomret/superdev/issues/1136) [#1132](https://codeberg.org/bomret/superdev/issues/1132) [#1133](https://codeberg.org/bomret/superdev/issues/1133) [#1135](https://codeberg.org/bomret/superdev/issues/1135) [#489](https://codeberg.org/bomret/superdev/issues/489) [#971](https://codeberg.org/bomret/superdev/issues/971) [#489](https://codeberg.org/bomret/superdev/issues/489) [#1136](https://codeberg.org/bomret/superdev/issues/1136) [#1132](https://codeberg.org/bomret/superdev/issues/1132) [#1134](https://codeberg.org/bomret/superdev/issues/1134) [#1134](https://codeberg.org/bomret/superdev/issues/1134) [#1136](https://codeberg.org/bomret/superdev/issues/1136) [#1133](https://codeberg.org/bomret/superdev/issues/1133) [#1034](https://codeberg.org/bomret/superdev/issues/1034) [#1135](https://codeberg.org/bomret/superdev/issues/1135) [#1132](https://codeberg.org/bomret/superdev/issues/1132) [#1133](https://codeberg.org/bomret/superdev/issues/1133)

# [0.73.0](https://codeberg.org/bomret/superdev/compare/v0.72.0...v0.73.0) (2026-10-14)


### Bug Fixes

* **run-tests:** run the superdev-view mod suite in a focused run that reaches the mod ([#1178](https://codeberg.org/bomret/superdev/issues/1178)) ([6d563a2](https://codeberg.org/bomret/superdev/commit/6d563a2fdbd7b9bb5521d8886ffd55ba51f7d530))


### Features

* **hooks:** superdev runs on Windows with Git Bash ([c7b428b](https://codeberg.org/bomret/superdev/commit/c7b428b15c662b839ceaad63011b7ab24117e936))

# [0.72.0](https://codeberg.org/bomret/superdev/compare/v0.71.0...v0.72.0) (2026-10-13)


### Bug Fixes

* **hooks:** refuse a dispatched implementer's file-tool write outside .superdev/ ([#1129](https://codeberg.org/bomret/superdev/issues/1129)) ([d53e431](https://codeberg.org/bomret/superdev/commit/d53e431ca25a64fd10ff10d71462ea18e15cfac1))


### Features

* **superdev-view:** draw each slice as a collapsible group and each dispatch run as one line ([#1130](https://codeberg.org/bomret/superdev/issues/1130)) ([f777c1c](https://codeberg.org/bomret/superdev/commit/f777c1c40610d7cf4269298e9b17734ef60fb13c))

# [0.71.0](https://codeberg.org/bomret/superdev/compare/v0.70.1...v0.71.0) (2026-10-12)


### Bug Fixes

* **kb:** find reads every wiki listing page before it answers absent ([#1103](https://codeberg.org/bomret/superdev/issues/1103)) ([626b892](https://codeberg.org/bomret/superdev/commit/626b892a6e0f1ba81ef52d41ab19202b2bd2113c))
* **scope:** the fail-to-pass bound has a floor of 10 seconds ([6a5b5aa](https://codeberg.org/bomret/superdev/commit/6a5b5aa5680cbd3079b04274faed320f95c9ac21))


### Features

* **plan:** absorb open triage records, and a triage write joins a matching one ([d4df17a](https://codeberg.org/bomret/superdev/commit/d4df17a654965c9368082913d84dd3f54144aa3a))
* **profile:** name a scope run's time sinks ([fa64f8e](https://codeberg.org/bomret/superdev/commit/fa64f8e49f1e950c9a8fc2c620ee7195e262760a))
* **scope:** every chain command records its start and its end, and the event log draws them ([c00b85a](https://codeberg.org/bomret/superdev/commit/c00b85aca8103f11174e501efe1ed0112254c3d0))

## [0.70.1](https://codeberg.org/bomret/superdev/compare/v0.70.0...v0.70.1) (2026-10-12)


### Bug Fixes

* **hooks:** Bash guards read backslash-escaped words, dash's (( subshells, and non-canonical run-state paths ([#1071](https://codeberg.org/bomret/superdev/issues/1071)) ([6fdeee6](https://codeberg.org/bomret/superdev/commit/6fdeee6f478ebb4ee0845a03241441e259ae2ec7))
* **scope:** rotate the trace with a closed ledger, refuse Stage-less input, record fail-to-pass start failures ([6527d8e](https://codeberg.org/bomret/superdev/commit/6527d8ea8b47db3dbfd926f95b28aeb5dbc6be68))
* **superdev-view:** every event-log line stays one row on the desktop side pane ([79b9957](https://codeberg.org/bomret/superdev/commit/79b99578e88d8243256d6d5d26820b2ae3ad0f9a))

# [0.70.0](https://codeberg.org/bomret/superdev/compare/v0.69.1...v0.70.0) (2026-10-11)


### Features

* **run-trace:** the run trace records every fact the scope view shows ([#1058](https://codeberg.org/bomret/superdev/issues/1058)) ([d3ad873](https://codeberg.org/bomret/superdev/commit/d3ad873b4e8679014ca9bdd17ae02fd68d03497f))

## [0.69.1](https://codeberg.org/bomret/superdev/compare/v0.69.0...v0.69.1) (2026-10-11)


### Bug Fixes

* **hooks:** Bash hooks read shell words with one balancing scanner ([#1050](https://codeberg.org/bomret/superdev/issues/1050)) ([305344c](https://codeberg.org/bomret/superdev/commit/305344cb93021a5af5e80f9ce1cd4bfbd8581432))

# [0.69.0](https://codeberg.org/bomret/superdev/compare/v0.68.0...v0.69.0) (2026-10-11)


### Features

* **implement:** a fail-to-pass run shows a change's tests discriminate ([5411a91](https://codeberg.org/bomret/superdev/commit/5411a91cedbb39e3f9f9bb8c4fd60d4eeff5c4ad))
* **plan:** every plan carries release-risk criteria ([#1002](https://codeberg.org/bomret/superdev/issues/1002)) ([ed2ad23](https://codeberg.org/bomret/superdev/commit/ed2ad23d502af31e988e188d5664685ecf738c63))
* **run-trace:** record each slice review's verdict in the run trace ([#1035](https://codeberg.org/bomret/superdev/issues/1035)) ([b955709](https://codeberg.org/bomret/superdev/commit/b955709f5c52151e4118f4bec341146f7632157b))


### Performance Improvements

* **implement:** faster full-tier slice loop ([#1043](https://codeberg.org/bomret/superdev/issues/1043)) ([382af86](https://codeberg.org/bomret/superdev/commit/382af86707cb8baaf26f920777f9029f521d1fb7))

# [0.68.0](https://codeberg.org/bomret/superdev/compare/v0.67.1...v0.68.0) (2026-10-09)


### Features

* **review:** flag vocabulary that drifts from the glossary ([f527383](https://codeberg.org/bomret/superdev/commit/f52738371d5a5db6ed8a1d2c2e45f3d84fd6b664))
* **ship:** offer to start verify-ship and wrap-up after the merge ([75859c6](https://codeberg.org/bomret/superdev/commit/75859c62cea063bcd5ca4240945638fe5fadf29a))

## [0.67.1](https://codeberg.org/bomret/superdev/compare/v0.67.0...v0.67.1) (2026-10-09)


### Bug Fixes

* **marketplace:** pin the plugin source to the release tag ([#977](https://codeberg.org/bomret/superdev/issues/977)) ([a0a1aa3](https://codeberg.org/bomret/superdev/commit/a0a1aa32a983f17aa9af8b89d7dbc544748a9be9))

# [0.67.0](https://codeberg.org/bomret/superdev/compare/v0.66.1...v0.67.0) (2026-10-09)


### Bug Fixes

* **prose:** plan and implement start setup and plan through the Skill tool ([#972](https://codeberg.org/bomret/superdev/issues/972)) ([98323dc](https://codeberg.org/bomret/superdev/commit/98323dcad184ce4121359b92c4a11bcc828c9a8b))
* **scope:** carry a green suite record across Markdown-only doc commits ([#969](https://codeberg.org/bomret/superdev/issues/969)) ([50f286b](https://codeberg.org/bomret/superdev/commit/50f286b32efdf3f3e7760b418f3160052574ebf2))
* **scope:** find ADR and invariant numbering collisions by number, not by conflict ([#966](https://codeberg.org/bomret/superdev/issues/966)) ([4f5bc26](https://codeberg.org/bomret/superdev/commit/4f5bc26bde4ca5a17f03813376f1a1ad116a7bc0))
* **tests:** the test run passes on a busy machine ([a880869](https://codeberg.org/bomret/superdev/commit/a8808690b0c416f7607789d993839b2c2ca298ab))


### Features

* **hooks:** the run trace records trustworthy evidence ([354801c](https://codeberg.org/bomret/superdev/commit/354801c321fb607a2ac3ca56961804ee4e1ce5f6))
* **plan:** repair a failed verification as its own fix feature ([#960](https://codeberg.org/bomret/superdev/issues/960)) ([1a0841b](https://codeberg.org/bomret/superdev/commit/1a0841bb55d8f604442c67660b2ab4d692fe5741)), closes [#932](https://codeberg.org/bomret/superdev/issues/932) [#935](https://codeberg.org/bomret/superdev/issues/935) [#933](https://codeberg.org/bomret/superdev/issues/933) [#956](https://codeberg.org/bomret/superdev/issues/956) [#956](https://codeberg.org/bomret/superdev/issues/956)

## [0.66.1](https://codeberg.org/bomret/superdev/compare/v0.66.0...v0.66.1) (2026-10-08)


### Bug Fixes

* **hooks:** close the 2026-10-05 sweep findings in the guardrails, docs, and tests ([fb91593](https://codeberg.org/bomret/superdev/commit/fb9159323eb6f9fe63492543bfa966835a6f17d1))

# [0.66.0](https://codeberg.org/bomret/superdev/compare/v0.65.0...v0.66.0) (2026-10-05)


### Features

* **implement:** bring the remote base into the scope branch before the first slice ([#889](https://codeberg.org/bomret/superdev/issues/889)) ([416b49a](https://codeberg.org/bomret/superdev/commit/416b49a458864fe74aa97f55e700a0ddca0dd220))

# [0.65.0](https://codeberg.org/bomret/superdev/compare/v0.64.0...v0.65.0) (2026-10-05)


### Features

* **review:** a run resolves a deferred finding it later fixes ([#891](https://codeberg.org/bomret/superdev/issues/891)) ([beb74cd](https://codeberg.org/bomret/superdev/commit/beb74cd7590af37d74a410eb7366443c7b7cebc4))

# [0.64.0](https://codeberg.org/bomret/superdev/compare/v0.63.0...v0.64.0) (2026-10-05)


### Bug Fixes

* **drift:** flag every body edit whose flag does not read a file, in fused spellings and fenced shell blocks ([96686cb](https://codeberg.org/bomret/superdev/commit/96686cbf667d79e56759d57f645a2fedf3f9bb2b))
* **prose:** mark a deliberate simplification with `simplicity:` ([2ccfe5d](https://codeberg.org/bomret/superdev/commit/2ccfe5d345de0ea1acbb18cf6eaa6a9c4cf10dc6))
* **staged-pages-at-close:** stage pages in the main working tree and name them at every close step ([#880](https://codeberg.org/bomret/superdev/issues/880)) ([8eb3a19](https://codeberg.org/bomret/superdev/commit/8eb3a19aef63e5d4309ca4cd5c4822b5e20a079e))


### Features

* **interview:** offer only vetted options, at most two per question ([#887](https://codeberg.org/bomret/superdev/issues/887)) ([159ce39](https://codeberg.org/bomret/superdev/commit/159ce3911bc8a94297b43b8a9f37c7371911db4b))
* **review:** run reviews and fixes on measured model tiers, and reconcile every sibling surface a fix touches ([75caf54](https://codeberg.org/bomret/superdev/commit/75caf54ba1d59bafd1f4e4fb7270a84335c05837))
* **run-trace:** a hook-written run trace backs the TDD order and the suite record ([#867](https://codeberg.org/bomret/superdev/issues/867)) ([de877ab](https://codeberg.org/bomret/superdev/commit/de877abf9c49353de054a363870ab0da187d7d52))
* **ship:** name wrap-up when nothing is left to verify ([549d7ec](https://codeberg.org/bomret/superdev/commit/549d7ec835fe2bb28b8386b71bc4026572c1208f))

# [0.63.0](https://codeberg.org/bomret/superdev/compare/v0.62.0...v0.63.0) (2026-10-05)


### Bug Fixes

* **anchor-body-write:** edit an anchor body only through one gated, file-based rule ([da28872](https://codeberg.org/bomret/superdev/commit/da28872b9a05ec03e046b96791ea7e5d9dacd017))
* **drift-selftest:** exercise every contract row and derive the test roster from tests/ ([425bdbf](https://codeberg.org/bomret/superdev/commit/425bdbf1513eb6a77aadbde23e13c388921c0e3a))
* **green-gate:** fail closed on a -C or --work-tree value naming an unexpanded shell variable ([0868ea0](https://codeberg.org/bomret/superdev/commit/0868ea033700f45de9e82657f3ad8b460469f900))
* **hooks:** block ledger writes behind an unbalanced substitution and read nested option values ([#841](https://codeberg.org/bomret/superdev/issues/841)) ([793a346](https://codeberg.org/bomret/superdev/commit/793a34638281959312f566632bb45f003e04e09c)), closes [#825](https://codeberg.org/bomret/superdev/issues/825) [#806](https://codeberg.org/bomret/superdev/issues/806) [#825](https://codeberg.org/bomret/superdev/issues/825) [#825](https://codeberg.org/bomret/superdev/issues/825) [#825](https://codeberg.org/bomret/superdev/issues/825) [#825](https://codeberg.org/bomret/superdev/issues/825)
* **hooks:** read an unquoted command substitution containing spaces as one shell word ([#825](https://codeberg.org/bomret/superdev/issues/825)) ([e46d28b](https://codeberg.org/bomret/superdev/commit/e46d28b1a114cf1e4a2a6947fba32c1343f095af)), closes [#806](https://codeberg.org/bomret/superdev/issues/806) [#806](https://codeberg.org/bomret/superdev/issues/806)
* **prose:** plan hands every scope to review, and setup names the per-language section's file ([94eeea3](https://codeberg.org/bomret/superdev/commit/94eeea3d8ed26cd087a46b3b997122415e1ef13c))
* **run-lock-test:** name the suite's temp root with mkdtemp so concurrent runs stop colliding ([8e695d9](https://codeberg.org/bomret/superdev/commit/8e695d9e736b4f777d31a01e5bdd0f9206a44fb0))


### Features

* **blind-slice-review:** the slice review settles its verdict before it reads the progress log ([d4d06b7](https://codeberg.org/bomret/superdev/commit/d4d06b780c3ceb5a333a7752142352a45921f5b8))
* **brainstorm:** write the intent as a draft while the interview runs ([8c591d7](https://codeberg.org/bomret/superdev/commit/8c591d70a18f2a92da63221845c567cfabb4ca67))
* **close-the-fix-loop:** fix every review finding, keep guard-rail remedies in the loop, derive criteria at plan time ([9e81c7f](https://codeberg.org/bomret/superdev/commit/9e81c7fe8995cf6b490a91523bdade528aae8833))
* **response-shapes:** end commands on a shared Next block and report brainstorm in a fixed shape ([ed1e666](https://codeberg.org/bomret/superdev/commit/ed1e666998ff60ec73eb080a3f5b3369a57d257a))

# [0.62.0](https://codeberg.org/bomret/superdev/compare/v0.61.0...v0.62.0) (2026-10-01)


### Features

* **remove-local-slice-store:** remove the local-file slice store ([cd13c9f](https://codeberg.org/bomret/superdev/commit/cd13c9fb033f5d04d2cc110538e87aeaccea70f2))

# [0.61.0](https://codeberg.org/bomret/superdev/compare/v0.60.0...v0.61.0) (2026-10-01)


### Features

* **forgejo-tea:** Forgejo backends reach the host through tea only ([9d99dab](https://codeberg.org/bomret/superdev/commit/9d99dab30bddc6cf5f1aa97dd530d8e415190362))
* **verify-and-wrap-up:** verify-ship and wrap-up close a shipped scope ([abb810b](https://codeberg.org/bomret/superdev/commit/abb810bb0f32aff2d845706015d3e4f66a4f6d83))

# [0.60.0](https://codeberg.org/bomret/superdev/compare/v0.59.0...v0.60.0) (2026-10-01)


### Bug Fixes

* **confluence-storage-body:** publish Confluence pages as formatted pages under their parent ([40dcb30](https://codeberg.org/bomret/superdev/commit/40dcb30a1b6a190a7786d078476c9d6f01426f4c))


### Features

* **affected-suites:** an affected full command and a whole-repo gate before the pull request ([d3c55bb](https://codeberg.org/bomret/superdev/commit/d3c55bb57fa63bd5bdf9f91b6f4bd1da538c2d2b))

# [0.59.0](https://codeberg.org/bomret/superdev/compare/v0.58.0...v0.59.0) (2026-09-30)


### Bug Fixes

* **kb-commands:** run the wiki backend commands through the tea CLI ([#782](https://codeberg.org/bomret/superdev/issues/782)) ([ad42ace](https://codeberg.org/bomret/superdev/commit/ad42acee88ce4be84a57f382be5eb2d1b000213f))


### Features

* **setup-seed-reconcile:** setup reconciles config documents with their seeds ([caf3cab](https://codeberg.org/bomret/superdev/commit/caf3cab46c4ff45ed4be0c5c73ac7f1844d1df87))

# [0.58.0](https://codeberg.org/bomret/superdev/compare/v0.57.0...v0.58.0) (2026-09-30)


### Features

* **remove-afk:** remove the afk command ([a16e985](https://codeberg.org/bomret/superdev/commit/a16e9859872d15fb476a9a1571363e1f4937f204))

# [0.57.0](https://codeberg.org/bomret/superdev/compare/v0.56.2...v0.57.0) (2026-09-30)


### Features

* **run-profile:** see where a scope run spent its time with /superdev:profile ([246f08d](https://codeberg.org/bomret/superdev/commit/246f08d1ac3c611e5f4cafdd5c29fa587a31f5a5))

## [0.56.2](https://codeberg.org/bomret/superdev/compare/v0.56.1...v0.56.2) (2026-09-29)


### Bug Fixes

* **ship-deploys-followups:** ship shows every deploy config it runs, and the deploy wording follow-ups ([490e25c](https://codeberg.org/bomret/superdev/commit/490e25cc91a1f8467c9ec3ae6975be71c4ba4d19))

## [0.56.1](https://codeberg.org/bomret/superdev/compare/v0.56.0...v0.56.1) (2026-09-29)


### Bug Fixes

* **citation-leading-underscore:** read a citation with an underscore in front ([8d03b46](https://codeberg.org/bomret/superdev/commit/8d03b465abdff2de19e2068f0d12afc6d58a14c1))
* **repo-move:** point the plugin and docs at bomret/superdev ([c96a400](https://codeberg.org/bomret/superdev/commit/c96a4002cf94381bc7b959c51492d021dec7deff))

# [0.56.0](https://codeberg.org/Zuhause/superdev/compare/v0.55.0...v0.56.0) (2026-09-28)


### Bug Fixes

* **invariant-check-underscores:** stop reading an underscore as a word ([68af9b0](https://codeberg.org/Zuhause/superdev/commit/68af9b0d4c0772faf830f18b65d23954c544eb74))
* **invariant-check:** read a glossary term that opens a list item ([#740](https://codeberg.org/Zuhause/superdev/issues/740)) ([6eb0cfa](https://codeberg.org/Zuhause/superdev/commit/6eb0cfa111d3f5212d95b73d4062f8a88929c5e7))


### Features

* **ship-deploys:** ship deploys the merged commit under the repository's deploy posture ([59e5761](https://codeberg.org/Zuhause/superdev/commit/59e5761ae50e4ee34d94cc24a0020c4d176d12b5))

# [0.55.0](https://codeberg.org/Zuhause/superdev/compare/v0.54.1...v0.55.0) (2026-09-28)


### Bug Fixes

* **bridge-kill-failure:** block a timed-out hook whose kill fails ([8116e66](https://codeberg.org/Zuhause/superdev/commit/8116e666a8e9abac45a838c1a44c92be72252ad6))


### Features

* **claude-code-only:** make superdev a Claude Code-only plugin ([a23783e](https://codeberg.org/Zuhause/superdev/commit/a23783e44bc77820aca265fa35db5580dc38fb99))
* **interview:** offer only live options, and fix a defect the plan finds ([#739](https://codeberg.org/Zuhause/superdev/issues/739)) ([b6b86a0](https://codeberg.org/Zuhause/superdev/commit/b6b86a067b4fbb7b7dc9f112b6ca05c3ccc3cf8b)), closes [#711](https://codeberg.org/Zuhause/superdev/issues/711) [#712](https://codeberg.org/Zuhause/superdev/issues/712) [#712](https://codeberg.org/Zuhause/superdev/issues/712) [#712](https://codeberg.org/Zuhause/superdev/issues/712) [#712](https://codeberg.org/Zuhause/superdev/issues/712) [#713](https://codeberg.org/Zuhause/superdev/issues/713) [#713](https://codeberg.org/Zuhause/superdev/issues/713) [#713](https://codeberg.org/Zuhause/superdev/issues/713) [#712](https://codeberg.org/Zuhause/superdev/issues/712) [#713](https://codeberg.org/Zuhause/superdev/issues/713) [#738](https://codeberg.org/Zuhause/superdev/issues/738) [#714](https://codeberg.org/Zuhause/superdev/issues/714) [#714](https://codeberg.org/Zuhause/superdev/issues/714) [#694](https://codeberg.org/Zuhause/superdev/issues/694) [#704](https://codeberg.org/Zuhause/superdev/issues/704) [#705](https://codeberg.org/Zuhause/superdev/issues/705)
* **invariant-citations:** resolve every INV citation outside the register ([bc343ed](https://codeberg.org/Zuhause/superdev/commit/bc343edfe51ce15d779fc0bd494aca8919057663))


### BREAKING CHANGES

* **claude-code-only:** superdev no longer renders for OpenCode or Codex. Users on those harnesses stay on v0.54.1.

## [0.54.1](https://codeberg.org/Zuhause/superdev/compare/v0.54.0...v0.54.1) (2026-09-28)


### Bug Fixes

* **bridge-spawn-failure:** answer every spawn failure, and retry a transient one once ([#708](https://codeberg.org/Zuhause/superdev/issues/708)) ([aa1fe0d](https://codeberg.org/Zuhause/superdev/commit/aa1fe0d3a271704244abb40f2f2686bb13ec1def)), closes [#681](https://codeberg.org/Zuhause/superdev/issues/681) [#681](https://codeberg.org/Zuhause/superdev/issues/681) [#688](https://codeberg.org/Zuhause/superdev/issues/688) [#706](https://codeberg.org/Zuhause/superdev/issues/706)

# [0.54.0](https://codeberg.org/Zuhause/superdev/compare/v0.53.1...v0.54.0) (2026-09-28)


### Features

* **ship:** merge the pull request with /superdev:ship, open it with /superdev:submit-pr ([#710](https://codeberg.org/Zuhause/superdev/issues/710)) ([e0e304d](https://codeberg.org/Zuhause/superdev/commit/e0e304d419628fbaa6b398c0455540c47ab871e3)), closes [#709](https://codeberg.org/Zuhause/superdev/issues/709)

## [0.53.1](https://codeberg.org/Zuhause/superdev/compare/v0.53.0...v0.53.1) (2026-09-26)


### Bug Fixes

* **repo-move:** point the plugin and docs at Zuhause/superdev ([#693](https://codeberg.org/Zuhause/superdev/issues/693)) ([04d371d](https://codeberg.org/Zuhause/superdev/commit/04d371d48028c923c51daf8a3cf1cf59250af008)), closes [#692](https://codeberg.org/Zuhause/superdev/issues/692)

# [0.53.0](https://codeberg.org/Zuhause/superdev/compare/v0.52.0...v0.53.0) (2026-09-26)


### Features

* **invariant-backfill:** backfill the invariant register and validate it ([#691](https://codeberg.org/Zuhause/superdev/issues/691)) ([cbb0cab](https://codeberg.org/Zuhause/superdev/commit/cbb0cabe778e808ff95158790a76857bb82249a4)), closes [#659](https://codeberg.org/Zuhause/superdev/issues/659) [#659](https://codeberg.org/Zuhause/superdev/issues/659) [#659](https://codeberg.org/Zuhause/superdev/issues/659) [#658](https://codeberg.org/Zuhause/superdev/issues/658) [#659](https://codeberg.org/Zuhause/superdev/issues/659) [#658](https://codeberg.org/Zuhause/superdev/issues/658) [#658](https://codeberg.org/Zuhause/superdev/issues/658) [#659](https://codeberg.org/Zuhause/superdev/issues/659) [#659](https://codeberg.org/Zuhause/superdev/issues/659) [#659](https://codeberg.org/Zuhause/superdev/issues/659) [#659](https://codeberg.org/Zuhause/superdev/issues/659) [#689](https://codeberg.org/Zuhause/superdev/issues/689)

# [0.52.0](https://codeberg.org/bomret/superdev/compare/v0.51.0...v0.52.0) (2026-09-25)


### Bug Fixes

* **document,afk:** hold the stage on a standing Unresolved entry (INV-0016) ([bcb60f6](https://codeberg.org/bomret/superdev/commit/bcb60f6304811ca2ef4d6f754e21364a2aa4bd95))
* **dod-line:** tick a checklist line with no tag segment ([5d63e43](https://codeberg.org/bomret/superdev/commit/5d63e432272476cb1e41b36c56895ea2c7241a38))
* **drift-check:** derive glossary citation coverage from heading references ([#639](https://codeberg.org/bomret/superdev/issues/639)) ([d672f1a](https://codeberg.org/bomret/superdev/commit/d672f1a9cdd4075084cee4cae75d376f9042211b)), closes [#637](https://codeberg.org/bomret/superdev/issues/637)
* **drift-check:** pin ADR 0095's accepted-verdict prohibition and decision point ([7ba889b](https://codeberg.org/bomret/superdev/commit/7ba889b6c0f800c70a33c11dcdb504b77ac0ab1f)), closes [#1](https://codeberg.org/bomret/superdev/issues/1) [#2](https://codeberg.org/bomret/superdev/issues/2)
* **drift-check:** pin the stdin-heredoc wording for add-denial/reset-denials ([d60e5ab](https://codeberg.org/bomret/superdev/commit/d60e5abaa2b2412326cf6aa876fe0658561bdff0))
* **knowledge-base-confluence:** add a read command template ([#677](https://codeberg.org/bomret/superdev/issues/677)) ([b255b36](https://codeberg.org/bomret/superdev/commit/b255b363cb1dbec4f16e6b924e5e4d976ceb9b86))
* **publish-kb:** refuse a patch on a non-markdown knowledge-base body format ([bb537ec](https://codeberg.org/bomret/superdev/commit/bb537ece3b9d522e66cf7dc3769f6789bb2bbbab))
* **scope-js:** pass Definition-of-Done text to dod-line without shell interpolation ([3558dbd](https://codeberg.org/bomret/superdev/commit/3558dbdeece262cae0a7ec2962ad357e767170c8)), closes [#680](https://codeberg.org/bomret/superdev/issues/680)
* **scope-js:** read degraded add-denial and reset-denials text from stdin ([a8a8c09](https://codeberg.org/bomret/superdev/commit/a8a8c095687b070648747a44104d49d9a815cb2a))


### Features

* **dod:** tick the Definition of Done while the run works ([#665](https://codeberg.org/bomret/superdev/issues/665)) ([d3dd7d4](https://codeberg.org/bomret/superdev/commit/d3dd7d4d87c5a9199149c0795623b80f0ea7a9d7)), closes [#647](https://codeberg.org/bomret/superdev/issues/647) [#649](https://codeberg.org/bomret/superdev/issues/649) [#650](https://codeberg.org/bomret/superdev/issues/650) [#650](https://codeberg.org/bomret/superdev/issues/650) [#649](https://codeberg.org/bomret/superdev/issues/649) [#648](https://codeberg.org/bomret/superdev/issues/648) [#651](https://codeberg.org/bomret/superdev/issues/651) [#651](https://codeberg.org/bomret/superdev/issues/651) [#651](https://codeberg.org/bomret/superdev/issues/651) [#653](https://codeberg.org/bomret/superdev/issues/653) [#653](https://codeberg.org/bomret/superdev/issues/653) [#653](https://codeberg.org/bomret/superdev/issues/653) [#653](https://codeberg.org/bomret/superdev/issues/653) [#652](https://codeberg.org/bomret/superdev/issues/652) [#652](https://codeberg.org/bomret/superdev/issues/652) [#647](https://codeberg.org/bomret/superdev/issues/647) [#648](https://codeberg.org/bomret/superdev/issues/648) [#649](https://codeberg.org/bomret/superdev/issues/649) [#650](https://codeberg.org/bomret/superdev/issues/650) [#651](https://codeberg.org/bomret/superdev/issues/651) [#653](https://codeberg.org/bomret/superdev/issues/653) [#652](https://codeberg.org/bomret/superdev/issues/652) [#660](https://codeberg.org/bomret/superdev/issues/660) [#655](https://codeberg.org/bomret/superdev/issues/655) [#656](https://codeberg.org/bomret/superdev/issues/656) [#660](https://codeberg.org/bomret/superdev/issues/660) [#661](https://codeberg.org/bomret/superdev/issues/661) [#662](https://codeberg.org/bomret/superdev/issues/662) [#663](https://codeberg.org/bomret/superdev/issues/663) [#654](https://codeberg.org/bomret/superdev/issues/654)
* **scope-js:** add the accepted Definition-of-Done verdict and fix dod-line matching (triage [#679](https://codeberg.org/bomret/superdev/issues/679)) ([9b21e72](https://codeberg.org/bomret/superdev/commit/9b21e72f4df26c7a8089535a54108ae7b86022e7))

# [0.51.0](https://codeberg.org/bomret/superdev/compare/v0.50.2...v0.51.0) (2026-09-23)


### Bug Fixes

* **bridge:** a killed gate is not a passing gate, and a gate that never ran is neither ([#630](https://codeberg.org/bomret/superdev/issues/630)) ([7026c9f](https://codeberg.org/bomret/superdev/commit/7026c9f66144f0a4fbc7c2427a3173228b6390e6)), closes [#616](https://codeberg.org/bomret/superdev/issues/616) [#617](https://codeberg.org/bomret/superdev/issues/617) [#618](https://codeberg.org/bomret/superdev/issues/618) [#606](https://codeberg.org/bomret/superdev/issues/606) [#607](https://codeberg.org/bomret/superdev/issues/607) [#607](https://codeberg.org/bomret/superdev/issues/607)
* **drift-check:** pin the observation-capture reminder at every subagent dispatch ([#636](https://codeberg.org/bomret/superdev/issues/636)) ([820ee22](https://codeberg.org/bomret/superdev/commit/820ee222934594dcc482aa35170aed93ae7c5081)), closes [#635](https://codeberg.org/bomret/superdev/issues/635)
* **scope-mode:** a caller consults the run lock before it writes, not after ([#632](https://codeberg.org/bomret/superdev/issues/632)) ([025a6b1](https://codeberg.org/bomret/superdev/commit/025a6b1000c411406ece248850e38a0fd55af1f5)), closes [#621](https://codeberg.org/bomret/superdev/issues/621) [#510](https://codeberg.org/bomret/superdev/issues/510) [#510](https://codeberg.org/bomret/superdev/issues/510) [#620](https://codeberg.org/bomret/superdev/issues/620) [#623](https://codeberg.org/bomret/superdev/issues/623)


### Features

* **run-surfacings:** a run's surfacings get an owner ([#634](https://codeberg.org/bomret/superdev/issues/634)) ([4d0b0ac](https://codeberg.org/bomret/superdev/commit/4d0b0acc0988890be7f67bfda3b86c0548e58587)), closes [#600](https://codeberg.org/bomret/superdev/issues/600) [#603](https://codeberg.org/bomret/superdev/issues/603) [#601](https://codeberg.org/bomret/superdev/issues/601) [#605](https://codeberg.org/bomret/superdev/issues/605) [#602](https://codeberg.org/bomret/superdev/issues/602)

## [0.50.2](https://codeberg.org/bomret/superdev/compare/v0.50.1...v0.50.2) (2026-09-22)


### Bug Fixes

* **slicetree-sweep:** a slice cut from a moved-on scope branch is not worked ([f4fa2f7](https://codeberg.org/bomret/superdev/commit/f4fa2f7b405275dbc3417c163333f11325c4c380))

## [0.50.1](https://codeberg.org/bomret/superdev/compare/v0.50.0...v0.50.1) (2026-09-22)


### Bug Fixes

* **green-gate:** a spawn that was killed carries no verdict ([#608](https://codeberg.org/bomret/superdev/issues/608)) ([c6081e2](https://codeberg.org/bomret/superdev/commit/c6081e2d16bc8c4d944f77b70b707c8c5b5c0f2c)), closes [#591](https://codeberg.org/bomret/superdev/issues/591) [#591](https://codeberg.org/bomret/superdev/issues/591) [#594](https://codeberg.org/bomret/superdev/issues/594) [#595](https://codeberg.org/bomret/superdev/issues/595) [#596](https://codeberg.org/bomret/superdev/issues/596) [#597](https://codeberg.org/bomret/superdev/issues/597) [#606](https://codeberg.org/bomret/superdev/issues/606) [#590](https://codeberg.org/bomret/superdev/issues/590) [#592](https://codeberg.org/bomret/superdev/issues/592) [#598](https://codeberg.org/bomret/superdev/issues/598)

# [0.50.0](https://codeberg.org/bomret/superdev/compare/v0.49.1...v0.50.0) (2026-09-22)


### Bug Fixes

* **backlog:** the survey names the moment the store was read ([ab8c961](https://codeberg.org/bomret/superdev/commit/ab8c961ac1b90c12e494865556cdb90ee888cc96)), closes [#573](https://codeberg.org/bomret/superdev/issues/573)


### Features

* **adapter:** render superdev for the Codex CLI harness ([#590](https://codeberg.org/bomret/superdev/issues/590)) ([1bc564e](https://codeberg.org/bomret/superdev/commit/1bc564e26b4710c54a606e482edd052a0115393a)), closes [#430](https://codeberg.org/bomret/superdev/issues/430) [#431](https://codeberg.org/bomret/superdev/issues/431) [#432](https://codeberg.org/bomret/superdev/issues/432) [#433](https://codeberg.org/bomret/superdev/issues/433)
* **verification:** the verification ceiling, and the focused command as required configuration ([#592](https://codeberg.org/bomret/superdev/issues/592)) ([edf20ed](https://codeberg.org/bomret/superdev/commit/edf20edda3cce20909cd52de9bc14427e37b7c23)), closes [#584](https://codeberg.org/bomret/superdev/issues/584) [#585](https://codeberg.org/bomret/superdev/issues/585) [#586](https://codeberg.org/bomret/superdev/issues/586) [#583](https://codeberg.org/bomret/superdev/issues/583) [#588](https://codeberg.org/bomret/superdev/issues/588) [#589](https://codeberg.org/bomret/superdev/issues/589)

## [0.49.1](https://codeberg.org/bomret/superdev/compare/v0.49.0...v0.49.1) (2026-09-21)


### Bug Fixes

* **plan:** a shipped scope takes no append ([#579](https://codeberg.org/bomret/superdev/issues/579)) ([7a94c36](https://codeberg.org/bomret/superdev/commit/7a94c36956995a27afe210b4f9f08857d8d0a2bf)), closes [#10](https://codeberg.org/bomret/superdev/issues/10) [#570](https://codeberg.org/bomret/superdev/issues/570) [#571](https://codeberg.org/bomret/superdev/issues/571) [#569](https://codeberg.org/bomret/superdev/issues/569) [#574](https://codeberg.org/bomret/superdev/issues/574)

# [0.49.0](https://codeberg.org/bomret/superdev/compare/v0.48.2...v0.49.0) (2026-09-21)


### Features

* **plan:** load-bearing commitments reach the invariant register ([#572](https://codeberg.org/bomret/superdev/issues/572)) ([1f2c6ab](https://codeberg.org/bomret/superdev/commit/1f2c6ab49c79d96907a1276f5982f1e4b6763f39)), closes [#556](https://codeberg.org/bomret/superdev/issues/556) [#557](https://codeberg.org/bomret/superdev/issues/557)

## [0.48.2](https://codeberg.org/bomret/superdev/compare/v0.48.1...v0.48.2) (2026-09-21)


### Bug Fixes

* **scope:** containment answers a conflicting merge-tree from base's history ([#563](https://codeberg.org/bomret/superdev/issues/563)) ([9737b19](https://codeberg.org/bomret/superdev/commit/9737b193845353eab234f327f2e8f383a6380cc3)), closes [#560](https://codeberg.org/bomret/superdev/issues/560) [#561](https://codeberg.org/bomret/superdev/issues/561) [#561](https://codeberg.org/bomret/superdev/issues/561) [#562](https://codeberg.org/bomret/superdev/issues/562)

## [0.48.1](https://codeberg.org/bomret/superdev/compare/v0.48.0...v0.48.1) (2026-09-21)


### Bug Fixes

* **plan:** a planned ledger hands the scope branch from plan to implement ([#558](https://codeberg.org/bomret/superdev/issues/558)) ([aefc2bc](https://codeberg.org/bomret/superdev/commit/aefc2bcefe42522a1024561d8036e4acbab95636)), closes [#417](https://codeberg.org/bomret/superdev/issues/417) [#510](https://codeberg.org/bomret/superdev/issues/510) [#509](https://codeberg.org/bomret/superdev/issues/509) [#554](https://codeberg.org/bomret/superdev/issues/554) [#549](https://codeberg.org/bomret/superdev/issues/549) [#550](https://codeberg.org/bomret/superdev/issues/550) [#551](https://codeberg.org/bomret/superdev/issues/551) [#553](https://codeberg.org/bomret/superdev/issues/553) [#552](https://codeberg.org/bomret/superdev/issues/552)

# [0.48.0](https://codeberg.org/bomret/superdev/compare/v0.47.0...v0.48.0) (2026-09-20)


### Bug Fixes

* **scope-mode:** one cascade resolves an empty argument ([#547](https://codeberg.org/bomret/superdev/issues/547)) ([f0f71e0](https://codeberg.org/bomret/superdev/commit/f0f71e0edc13c29bf1e8bb2480e6d37e062d7ac6)), closes [#544](https://codeberg.org/bomret/superdev/issues/544) [#546](https://codeberg.org/bomret/superdev/issues/546)


### Features

* **invariant-register:** invariants live in one central register ([#542](https://codeberg.org/bomret/superdev/issues/542)) ([9b6e7b5](https://codeberg.org/bomret/superdev/commit/9b6e7b51fa7e62a2ae409b2da6724297fe87985b)), closes [#537](https://codeberg.org/bomret/superdev/issues/537) [#538](https://codeberg.org/bomret/superdev/issues/538) [#539](https://codeberg.org/bomret/superdev/issues/539) [#536](https://codeberg.org/bomret/superdev/issues/536) [#535](https://codeberg.org/bomret/superdev/issues/535)

# [0.47.0](https://codeberg.org/bomret/superdev/compare/v0.46.0...v0.47.0) (2026-09-18)


### Bug Fixes

* **publish-kb:** bound every backend command with a timeout ([#534](https://codeberg.org/bomret/superdev/issues/534)) ([f9d78e9](https://codeberg.org/bomret/superdev/commit/f9d78e9c0f01dca5711d7218b728a15dbb755f2d)), closes [#530](https://codeberg.org/bomret/superdev/issues/530) [#531](https://codeberg.org/bomret/superdev/issues/531)
* **test-selection:** the in-loop test command is the cheap one ([#532](https://codeberg.org/bomret/superdev/issues/532)) ([5088447](https://codeberg.org/bomret/superdev/commit/508844726a036290439cedbc03385fe12d4bfe85)), closes [#517](https://codeberg.org/bomret/superdev/issues/517) [#516](https://codeberg.org/bomret/superdev/issues/516) [#517](https://codeberg.org/bomret/superdev/issues/517) [#515](https://codeberg.org/bomret/superdev/issues/515) [#521](https://codeberg.org/bomret/superdev/issues/521)


### Features

* **operator-identity:** move the slice-store assignee to untracked .superdev/info.json ([#528](https://codeberg.org/bomret/superdev/issues/528)) ([99a34e9](https://codeberg.org/bomret/superdev/commit/99a34e9b81c8dca359f2651a9554cef202e928fe)), closes [#514](https://codeberg.org/bomret/superdev/issues/514) [#513](https://codeberg.org/bomret/superdev/issues/513)

# [0.46.0](https://codeberg.org/bomret/superdev/compare/v0.45.0...v0.46.0) (2026-09-18)


### Features

* **publish-kb:** publish through a five-verb backend command contract ([#522](https://codeberg.org/bomret/superdev/issues/522)) ([22a63a3](https://codeberg.org/bomret/superdev/commit/22a63a3d00577909cd2e7dcd1e2e4d1bcccff9a3)), closes [#494](https://codeberg.org/bomret/superdev/issues/494) [#495](https://codeberg.org/bomret/superdev/issues/495) [#492](https://codeberg.org/bomret/superdev/issues/492) [#491](https://codeberg.org/bomret/superdev/issues/491) [#497](https://codeberg.org/bomret/superdev/issues/497) [#496](https://codeberg.org/bomret/superdev/issues/496) [#493](https://codeberg.org/bomret/superdev/issues/493) [#511](https://codeberg.org/bomret/superdev/issues/511) [#519](https://codeberg.org/bomret/superdev/issues/519)
* **sweep:** one read-only sweep over code, docs, tests, and config ([#520](https://codeberg.org/bomret/superdev/issues/520)) ([a815f21](https://codeberg.org/bomret/superdev/commit/a815f21dc06a301eacdae4fe8c19df6787a8ff74)), closes [#483](https://codeberg.org/bomret/superdev/issues/483) [#485](https://codeberg.org/bomret/superdev/issues/485) [#481](https://codeberg.org/bomret/superdev/issues/481) [#484](https://codeberg.org/bomret/superdev/issues/484) [#482](https://codeberg.org/bomret/superdev/issues/482)

# [0.45.0](https://codeberg.org/bomret/superdev/compare/v0.44.0...v0.45.0) (2026-09-17)


### Bug Fixes

* **eval:** the grader-shape gate tracks what the eval runner grades ([#490](https://codeberg.org/bomret/superdev/issues/490)) ([2dc7a05](https://codeberg.org/bomret/superdev/commit/2dc7a05a25eab70bb93da5445978c15d9c838d59)), closes [#477](https://codeberg.org/bomret/superdev/issues/477) [#476](https://codeberg.org/bomret/superdev/issues/476) [#479](https://codeberg.org/bomret/superdev/issues/479)
* **hooks:** reap the scope branch with its run root ([#478](https://codeberg.org/bomret/superdev/issues/478)) ([#502](https://codeberg.org/bomret/superdev/issues/502)) ([fb67372](https://codeberg.org/bomret/superdev/commit/fb673724deb6790b15f0e9d976d894a64302a859))
* **scope-mode:** refetch the base before answering not contained ([#487](https://codeberg.org/bomret/superdev/issues/487)) ([9853e7a](https://codeberg.org/bomret/superdev/commit/9853e7ae63a18dc6fc0cf81603aa3b15b5b83580)), closes [#469](https://codeberg.org/bomret/superdev/issues/469)


### Features

* **review-tests:** a measured, whole-tree test audit ([#503](https://codeberg.org/bomret/superdev/issues/503)) ([1802a83](https://codeberg.org/bomret/superdev/commit/1802a83a6ac8b28bc6324bb8153d9aaa641d15e8)), closes [#473](https://codeberg.org/bomret/superdev/issues/473) [#474](https://codeberg.org/bomret/superdev/issues/474) [#472](https://codeberg.org/bomret/superdev/issues/472)
* **review:** test cost is a review lens, and review can read standing code ([#464](https://codeberg.org/bomret/superdev/issues/464)) ([6e67de7](https://codeberg.org/bomret/superdev/commit/6e67de761ce4540bfda78173333473a33b993d0e)), closes [#459](https://codeberg.org/bomret/superdev/issues/459) [#461](https://codeberg.org/bomret/superdev/issues/461) [#460](https://codeberg.org/bomret/superdev/issues/460) [#462](https://codeberg.org/bomret/superdev/issues/462) [#463](https://codeberg.org/bomret/superdev/issues/463) [#458](https://codeberg.org/bomret/superdev/issues/458) [#459](https://codeberg.org/bomret/superdev/issues/459) [#460](https://codeberg.org/bomret/superdev/issues/460) [#461](https://codeberg.org/bomret/superdev/issues/461)

# [0.44.0](https://codeberg.org/bomret/superdev/compare/v0.43.0...v0.44.0) (2026-09-15)


### Features

* **plan:** require a Reachable: criterion in every Definition of Done ([#456](https://codeberg.org/bomret/superdev/issues/456)) ([c4a6246](https://codeberg.org/bomret/superdev/commit/c4a624658b394c7c3496a90f1d890f7228c6651f)), closes [#455](https://codeberg.org/bomret/superdev/issues/455) [#454](https://codeberg.org/bomret/superdev/issues/454) [#453](https://codeberg.org/bomret/superdev/issues/453)
* **prose-check:** apply controlled-prose to one piece of prose on demand ([#452](https://codeberg.org/bomret/superdev/issues/452)) ([c7182b3](https://codeberg.org/bomret/superdev/commit/c7182b35d99890824288e1613861292db7e21905)), closes [#435](https://codeberg.org/bomret/superdev/issues/435)

# [0.43.0](https://codeberg.org/bomret/superdev/compare/v0.42.0...v0.43.0) (2026-09-13)


### Bug Fixes

* **adapter:** restore OpenCode's own .env read guard on every rendered agent ([#420](https://codeberg.org/bomret/superdev/issues/420)) ([9c5b431](https://codeberg.org/bomret/superdev/commit/9c5b431f4af8d4cf36f676debce37f077e89fcf8)), closes [#419](https://codeberg.org/bomret/superdev/issues/419)
* **drift-check:** report a thrown scanner as that check's own gap ([#450](https://codeberg.org/bomret/superdev/issues/450)) ([ded25d4](https://codeberg.org/bomret/superdev/commit/ded25d44ec7d045932d179fa36c1910e564119bf)), closes [#434](https://codeberg.org/bomret/superdev/issues/434)
* **scope:** decide that a scope branch reached base by containment, not ancestry ([#418](https://codeberg.org/bomret/superdev/issues/418)) ([9c5a2ac](https://codeberg.org/bomret/superdev/commit/9c5a2acdd794f12f4f033452146629e35935f664)), closes [#417](https://codeberg.org/bomret/superdev/issues/417)


### Features

* **adapter:** render OpenCode prompts as skills, and afk as a command ([#428](https://codeberg.org/bomret/superdev/issues/428)) ([6075623](https://codeberg.org/bomret/superdev/commit/6075623263bbbfb0e345f640a1b36cfb93ae0089)), closes [#422](https://codeberg.org/bomret/superdev/issues/422) [#423](https://codeberg.org/bomret/superdev/issues/423) [#424](https://codeberg.org/bomret/superdev/issues/424) [#425](https://codeberg.org/bomret/superdev/issues/425) [#426](https://codeberg.org/bomret/superdev/issues/426) [#427](https://codeberg.org/bomret/superdev/issues/427)
* **scope:** guard the base-branch design-docs commit with a base lock ([#448](https://codeberg.org/bomret/superdev/issues/448)) ([b8fef2f](https://codeberg.org/bomret/superdev/commit/b8fef2fb07ae6f5c830e9fddbeec27153c06e65f)), closes [#436](https://codeberg.org/bomret/superdev/issues/436)

# [0.42.0](https://codeberg.org/bomret/superdev/compare/v0.41.0...v0.42.0) (2026-09-06)


### Bug Fixes

* **drift:** require a store's triage-record section to state its own exclusion rule ([#410](https://codeberg.org/bomret/superdev/issues/410)) ([aab46cf](https://codeberg.org/bomret/superdev/commit/aab46cfd08b44739c723c853cc3624e4f3f0984f)), closes [#409](https://codeberg.org/bomret/superdev/issues/409)


### Features

* **adapter:** give OpenCode a real, native upgrade command ([#412](https://codeberg.org/bomret/superdev/issues/412)) ([2ea2849](https://codeberg.org/bomret/superdev/commit/2ea2849824a2c9105f3c4f7b2d39759b8b325b67)), closes [#411](https://codeberg.org/bomret/superdev/issues/411)
* **adapter:** prompt interactively for missing OpenCode model-map aliases ([#406](https://codeberg.org/bomret/superdev/issues/406)) ([98ca7fe](https://codeberg.org/bomret/superdev/commit/98ca7feb7e424dc159e6f90aa63a5304359dc160)), closes [#382](https://codeberg.org/bomret/superdev/issues/382) [#385](https://codeberg.org/bomret/superdev/issues/385) [#383](https://codeberg.org/bomret/superdev/issues/383) [#384](https://codeberg.org/bomret/superdev/issues/384) [#381](https://codeberg.org/bomret/superdev/issues/381)


### Performance Improvements

* **review:** cut redundant review cost ([#404](https://codeberg.org/bomret/superdev/issues/404)) ([4724230](https://codeberg.org/bomret/superdev/commit/4724230f2ab663c82c6e09b7d15db56c2ae9ba96)), closes [#302](https://codeberg.org/bomret/superdev/issues/302) [#303](https://codeberg.org/bomret/superdev/issues/303) [#301](https://codeberg.org/bomret/superdev/issues/301) [#402](https://codeberg.org/bomret/superdev/issues/402) [#403](https://codeberg.org/bomret/superdev/issues/403)

# [0.41.0](https://codeberg.org/bomret/superdev/compare/v0.40.1...v0.41.0) (2026-09-04)


### Features

* **backlog:** print the untriaged bucket ([#401](https://codeberg.org/bomret/superdev/issues/401)) ([070d992](https://codeberg.org/bomret/superdev/commit/070d9923bc0ee07286596b37deba7d80824aca26)), closes [#400](https://codeberg.org/bomret/superdev/issues/400) [#399](https://codeberg.org/bomret/superdev/issues/399)

## [0.40.1](https://codeberg.org/bomret/superdev/compare/v0.40.0...v0.40.1) (2026-09-03)


### Bug Fixes

* **drift:** assert the `## Assignee` section, not just the configuration bullet ([#390](https://codeberg.org/bomret/superdev/issues/390)) ([fb44189](https://codeberg.org/bomret/superdev/commit/fb441897ce28fee671394bf2651222f632bda950)), closes [#388](https://codeberg.org/bomret/superdev/issues/388) [#386](https://codeberg.org/bomret/superdev/issues/386)
* **drift:** pin the specialising family's membership and the store side of `## Run state` ([#387](https://codeberg.org/bomret/superdev/issues/387)) ([99f40a5](https://codeberg.org/bomret/superdev/commit/99f40a568b1f4b4b66774863a095181823db57ca)), closes [#362](https://codeberg.org/bomret/superdev/issues/362) [#366](https://codeberg.org/bomret/superdev/issues/366) [#367](https://codeberg.org/bomret/superdev/issues/367) [#386](https://codeberg.org/bomret/superdev/issues/386)
* **glossary:** cite plan-contract.md from the specialising entries ([#397](https://codeberg.org/bomret/superdev/issues/397)) ([44d9dca](https://codeberg.org/bomret/superdev/commit/44d9dcab5d882515f0a5a5d77056add4023a1aea)), closes [#395](https://codeberg.org/bomret/superdev/issues/395) [#396](https://codeberg.org/bomret/superdev/issues/396) [#395](https://codeberg.org/bomret/superdev/issues/395)
* **opencode:** skip the upgrade skill in the OpenCode render ([#394](https://codeberg.org/bomret/superdev/issues/394)) ([d694ffc](https://codeberg.org/bomret/superdev/commit/d694ffc1e22cc5cb391a19f3143450e5df7e0b15)), closes [#393](https://codeberg.org/bomret/superdev/issues/393) [#393](https://codeberg.org/bomret/superdev/issues/393)

# [0.40.0](https://codeberg.org/bomret/superdev/compare/v0.39.0...v0.40.0) (2026-08-30)


### Features

* **adapter:** carry superdev as skills-canonical prose with an OpenCode adapter ([#380](https://codeberg.org/bomret/superdev/issues/380)) ([1e4975f](https://codeberg.org/bomret/superdev/commit/1e4975fa806017f8563bc773a1c4646573152565)), closes [#374](https://codeberg.org/bomret/superdev/issues/374) [#375](https://codeberg.org/bomret/superdev/issues/375) [#376](https://codeberg.org/bomret/superdev/issues/376) [#377](https://codeberg.org/bomret/superdev/issues/377) [#378](https://codeberg.org/bomret/superdev/issues/378) [#379](https://codeberg.org/bomret/superdev/issues/379)

# [0.39.0](https://codeberg.org/bomret/superdev/compare/v0.38.0...v0.39.0) (2026-08-28)


### Features

* **backlog:** survey the slice store by the action each item needs ([#371](https://codeberg.org/bomret/superdev/issues/371)) ([a96f9d4](https://codeberg.org/bomret/superdev/commit/a96f9d4ab34c43156ad192efaa79cc5e67691fe6)), closes [#370](https://codeberg.org/bomret/superdev/issues/370)

# [0.38.0](https://codeberg.org/bomret/superdev/compare/v0.37.1...v0.38.0) (2026-08-27)


### Bug Fixes

* **drift:** complete the source-sections pin family ([#364](https://codeberg.org/bomret/superdev/issues/364)) ([5acdc58](https://codeberg.org/bomret/superdev/commit/5acdc58b48289f39934f0acc01a7ac85814f656c)), closes [#359](https://codeberg.org/bomret/superdev/issues/359) [#360](https://codeberg.org/bomret/superdev/issues/360) [#355](https://codeberg.org/bomret/superdev/issues/355) [#358](https://codeberg.org/bomret/superdev/issues/358) [#360](https://codeberg.org/bomret/superdev/issues/360) [#361](https://codeberg.org/bomret/superdev/issues/361) [#362](https://codeberg.org/bomret/superdev/issues/362) [#363](https://codeberg.org/bomret/superdev/issues/363) [#355](https://codeberg.org/bomret/superdev/issues/355)
* **green-gate:** fail closed where superdev cannot see what it is verifying ([#343](https://codeberg.org/bomret/superdev/issues/343)) ([c5283c6](https://codeberg.org/bomret/superdev/commit/c5283c6cf16831357bfaffec551e377f474bfe78)), closes [#341](https://codeberg.org/bomret/superdev/issues/341) [#339](https://codeberg.org/bomret/superdev/issues/339) [#340](https://codeberg.org/bomret/superdev/issues/340)
* **hooks:** the merge matchers see every option that names the tree ([#351](https://codeberg.org/bomret/superdev/issues/351)) ([c860b4a](https://codeberg.org/bomret/superdev/commit/c860b4abd5b6c5572f4ca310ca2ed14c7eb9a831)), closes [#347](https://codeberg.org/bomret/superdev/issues/347) [#346](https://codeberg.org/bomret/superdev/issues/346)
* **plan-contract:** give the triage record a generic contract ([#358](https://codeberg.org/bomret/superdev/issues/358)) ([abc4f8d](https://codeberg.org/bomret/superdev/commit/abc4f8dbe7c9d9567224aeabd4be4749bbb05ad3)), closes [#354](https://codeberg.org/bomret/superdev/issues/354) [#355](https://codeberg.org/bomret/superdev/issues/355) [#356](https://codeberg.org/bomret/superdev/issues/356) [#357](https://codeberg.org/bomret/superdev/issues/357)


### Features

* **review:** a deferred finding becomes a triage record in the slice store ([#353](https://codeberg.org/bomret/superdev/issues/353)) ([339225d](https://codeberg.org/bomret/superdev/commit/339225d8de8ee8494229fbf49c7da59fd30c1a19))
* **scope:** a denial reset returns the budget and keeps the record ([#342](https://codeberg.org/bomret/superdev/issues/342)) ([9b942b4](https://codeberg.org/bomret/superdev/commit/9b942b4c454865b7c4ffea2756fd57b248ba47e0)), closes [#329](https://codeberg.org/bomret/superdev/issues/329) [#330](https://codeberg.org/bomret/superdev/issues/330) [#328](https://codeberg.org/bomret/superdev/issues/328) [#329](https://codeberg.org/bomret/superdev/issues/329)

## [0.37.1](https://codeberg.org/bomret/superdev/compare/v0.37.0...v0.37.1) (2026-08-26)


### Bug Fixes

* **implement:** the full tier runs in a scope worktree ([#338](https://codeberg.org/bomret/superdev/issues/338)) ([68d182f](https://codeberg.org/bomret/superdev/commit/68d182fcb5c7480d9a9e3f4c24de848c721f4c65)), closes [#336](https://codeberg.org/bomret/superdev/issues/336) [#335](https://codeberg.org/bomret/superdev/issues/335) [#334](https://codeberg.org/bomret/superdev/issues/334) [#332](https://codeberg.org/bomret/superdev/issues/332)

# [0.37.0](https://codeberg.org/bomret/superdev/compare/v0.36.1...v0.37.0) (2026-08-26)


### Features

* **drift:** record and pin append’s anchor-dependency exception ([#337](https://codeberg.org/bomret/superdev/issues/337)) ([10114ec](https://codeberg.org/bomret/superdev/commit/10114ecdae18ab50d943f5dfcc8d9b1046e0c111)), closes [#326](https://codeberg.org/bomret/superdev/issues/326) [#327](https://codeberg.org/bomret/superdev/issues/327) [#325](https://codeberg.org/bomret/superdev/issues/325)

## [0.36.1](https://codeberg.org/bomret/superdev/compare/v0.36.0...v0.36.1) (2026-08-25)


### Bug Fixes

* **agents:** tighten agent briefs, guard tool-agnostic prose with a drift check ([#331](https://codeberg.org/bomret/superdev/issues/331)) ([b1501d7](https://codeberg.org/bomret/superdev/commit/b1501d77de159f1b736b2047e799edaf4408b498))

# [0.36.0](https://codeberg.org/bomret/superdev/compare/v0.35.0...v0.36.0) (2026-08-25)


### Features

* **afk:** defer an anchor whose blocker has not shipped ([#316](https://codeberg.org/bomret/superdev/issues/316)) ([0b4721e](https://codeberg.org/bomret/superdev/commit/0b4721ebdd423f6b874f13eda1665cdf7cb3f692)), closes [#310](https://codeberg.org/bomret/superdev/issues/310) [#310](https://codeberg.org/bomret/superdev/issues/310) [#311](https://codeberg.org/bomret/superdev/issues/311)
* **plan:** sketch the design before decomposing ([#304](https://codeberg.org/bomret/superdev/issues/304)) ([158b8b5](https://codeberg.org/bomret/superdev/commit/158b8b5261e87984baf7260d3bf2eb133ca05794)), closes [#298](https://codeberg.org/bomret/superdev/issues/298) [#299](https://codeberg.org/bomret/superdev/issues/299)
* **review:** bound the fix loop and pin the dispatch prose ([#291](https://codeberg.org/bomret/superdev/issues/291)) ([f5d9e0d](https://codeberg.org/bomret/superdev/commit/f5d9e0df46e613e12d0a8be109fdb1ac2cd0efb0)), closes [#288](https://codeberg.org/bomret/superdev/issues/288) [#289](https://codeberg.org/bomret/superdev/issues/289) [#288](https://codeberg.org/bomret/superdev/issues/288) [#290](https://codeberg.org/bomret/superdev/issues/290)
* **scope:** cap an unattended run at two denied verification dispatches ([#323](https://codeberg.org/bomret/superdev/issues/323)) ([8efd7c4](https://codeberg.org/bomret/superdev/commit/8efd7c4e37e4638fa6313ff25fe92cae19765a76)), closes [#315](https://codeberg.org/bomret/superdev/issues/315) [#314](https://codeberg.org/bomret/superdev/issues/314)
* **scope:** key the unattended block on authorship, not on denial ([#312](https://codeberg.org/bomret/superdev/issues/312)) ([93ec3bb](https://codeberg.org/bomret/superdev/commit/93ec3bb23362a05b32ff87b11763f420fc3604f4)), closes [#307](https://codeberg.org/bomret/superdev/issues/307) [#308](https://codeberg.org/bomret/superdev/issues/308) [#306](https://codeberg.org/bomret/superdev/issues/306)
* **scope:** mirror run state to the scope anchor ([#324](https://codeberg.org/bomret/superdev/issues/324)) ([1869091](https://codeberg.org/bomret/superdev/commit/186909157da42d683c49dae1f1b833f6fc47dd23)), closes [#322](https://codeberg.org/bomret/superdev/issues/322) [#319](https://codeberg.org/bomret/superdev/issues/319) [#318](https://codeberg.org/bomret/superdev/issues/318) [#320](https://codeberg.org/bomret/superdev/issues/320) [#321](https://codeberg.org/bomret/superdev/issues/321) [#317](https://codeberg.org/bomret/superdev/issues/317)
* **scope:** record a deferred finding and pin every contract path ([#296](https://codeberg.org/bomret/superdev/issues/296)) ([f4d16d4](https://codeberg.org/bomret/superdev/commit/f4d16d47b69a80868970157fe6461985602e37fa)), closes [#293](https://codeberg.org/bomret/superdev/issues/293) [#294](https://codeberg.org/bomret/superdev/issues/294) [#286](https://codeberg.org/bomret/superdev/issues/286) [#291](https://codeberg.org/bomret/superdev/issues/291) [#293](https://codeberg.org/bomret/superdev/issues/293) [#294](https://codeberg.org/bomret/superdev/issues/294) [#295](https://codeberg.org/bomret/superdev/issues/295)
* **verification:** one full-suite verification gate per scope ([#286](https://codeberg.org/bomret/superdev/issues/286)) ([06886b0](https://codeberg.org/bomret/superdev/commit/06886b0b1e49818ee547f6996f7960f74180fe22)), closes [#283](https://codeberg.org/bomret/superdev/issues/283) [#284](https://codeberg.org/bomret/superdev/issues/284) [#283](https://codeberg.org/bomret/superdev/issues/283) [#284](https://codeberg.org/bomret/superdev/issues/284) [#285](https://codeberg.org/bomret/superdev/issues/285)

# [0.35.0](https://codeberg.org/bomret/superdev/compare/v0.34.1...v0.35.0) (2026-08-21)


### Bug Fixes

* **afk:** persist the consecutive-block count in .superdev/afk-blocks ([0861d4b](https://codeberg.org/bomret/superdev/commit/0861d4baa603f7be98d6ede8a744cf42601a7b69))
* **eval-run:** close two harness bugs, trim prompt context load, add the full-tier eval case ([b2855b4](https://codeberg.org/bomret/superdev/commit/b2855b40fa53c3085d0b3ba471095c8b53e2e506))


### Features

* **plan:** gate implementation on a human release of the plan ([#281](https://codeberg.org/bomret/superdev/issues/281)) ([9641fbc](https://codeberg.org/bomret/superdev/commit/9641fbc81f5fa1a5e2675ac131a9ece49058e82f))

## [0.34.1](https://codeberg.org/bomret/superdev/compare/v0.34.0...v0.34.1) (2026-08-20)


### Bug Fixes

* **docs:** close the 26 prose defects the markdown audit found ([#277](https://codeberg.org/bomret/superdev/issues/277)) ([8ff3aae](https://codeberg.org/bomret/superdev/commit/8ff3aae98788f10f34508256fc1b0e50c2401f97))

# [0.34.0](https://codeberg.org/bomret/superdev/compare/v0.33.0...v0.34.0) (2026-08-19)


### Bug Fixes

* **drift:** catch passive/gerund backend verbs; refactor: dedupe scanners, trim dead code ([39a908a](https://codeberg.org/bomret/superdev/commit/39a908a78cf4940677f3325aef71bfec014cbfc8))
* **hooks:** close the three verified guardrail bugs and pin their shared regex ([b9b66ab](https://codeberg.org/bomret/superdev/commit/b9b66ab9228c2d485e1cc154543afab8435e9e11))
* **scripts:** close the four CLI edge-case bugs and drop two dead surfaces ([813add8](https://codeberg.org/bomret/superdev/commit/813add8e9cd8b82fe85c59824b8f168e40e1dfc0))


### Features

* import the skills-main disciplines — diagnosis, expand–contract, reuse audit, and interview sharpenings ([e4791b1](https://codeberg.org/bomret/superdev/commit/e4791b1af766d73fdc7d763fe18883b69e892a58))

# [0.33.0](https://codeberg.org/bomret/superdev/compare/v0.32.1...v0.33.0) (2026-08-19)


### Bug Fixes

* anchor the shipped hooks to CommonJS and guard the marketplace source ([0d0c33d](https://codeberg.org/bomret/superdev/commit/0d0c33d1193c4591f242dfdd977e9180d6a5b9e6)), closes [issue-#32](https://codeberg.org/issue-/issues/32)
* **run-lock:** answer not-fresh on an unreadable lock instead of crashing ([9ce5f22](https://codeberg.org/bomret/superdev/commit/9ce5f22b3823988d0f5116110a1bb6b0be4bff2d))


### Features

* ship only the runtime plugin files ([72f12ac](https://codeberg.org/bomret/superdev/commit/72f12ac12372684d2e2164856798870fd434f697))

## [0.32.1](https://codeberg.org/bomret/superdev/compare/v0.32.0...v0.32.1) (2026-08-19)


### Bug Fixes

* **green-gate:** name the real Claude Code hook timeout default ([e0a490b](https://codeberg.org/bomret/superdev/commit/e0a490b01b5e8524650688c9eda1a0e63a05e575)), closes [#268](https://codeberg.org/bomret/superdev/issues/268)

# [0.32.0](https://codeberg.org/bomret/superdev/compare/v0.31.0...v0.32.0) (2026-08-19)


### Features

* **lite:** the lite tier writes its own documentation ([#276](https://codeberg.org/bomret/superdev/issues/276)) ([310c659](https://codeberg.org/bomret/superdev/commit/310c6594865fe8eb6f4da91637e90d256d75c7b3)), closes [#273](https://codeberg.org/bomret/superdev/issues/273) [#274](https://codeberg.org/bomret/superdev/issues/274) [#275](https://codeberg.org/bomret/superdev/issues/275) [#273](https://codeberg.org/bomret/superdev/issues/273) [#274](https://codeberg.org/bomret/superdev/issues/274)

# [0.31.0](https://codeberg.org/bomret/superdev/compare/v0.30.0...v0.31.0) (2026-08-18)


### Bug Fixes

* drift-check covers what it claims about itself ([#269](https://codeberg.org/bomret/superdev/issues/269)) ([803b827](https://codeberg.org/bomret/superdev/commit/803b8272a36d977e54584ce96bb0dcfdbab69390)), closes [#266](https://codeberg.org/bomret/superdev/issues/266) [#265](https://codeberg.org/bomret/superdev/issues/265) [#261](https://codeberg.org/bomret/superdev/issues/261) [#262](https://codeberg.org/bomret/superdev/issues/262)


### Features

* **plan:** declare a slice's domain shapes before its first test ([#271](https://codeberg.org/bomret/superdev/issues/271)) ([219d88b](https://codeberg.org/bomret/superdev/commit/219d88b8533688df7b29ed35aca8f8141693bf80)), closes [#270](https://codeberg.org/bomret/superdev/issues/270)

# [0.30.0](https://codeberg.org/bomret/superdev/compare/v0.29.0...v0.30.0) (2026-08-18)


### Bug Fixes

* **drift-check:** meet a contract clause that wraps across a line ([f93d7a6](https://codeberg.org/bomret/superdev/commit/f93d7a601ecec86bf831564cd0c0710a74cdab86))
* **eval-run:** report a malformed regex grader instead of ending the run ([#253](https://codeberg.org/bomret/superdev/issues/253)) ([dafacbe](https://codeberg.org/bomret/superdev/commit/dafacbe197171c66d44cb43355daf72877f41416))
* **implement:** specify the scope branch per run kind ([#252](https://codeberg.org/bomret/superdev/issues/252)) ([dfb4de2](https://codeberg.org/bomret/superdev/commit/dfb4de24dbcfeefba0a34457fb6d152b51f872a2)), closes [#251](https://codeberg.org/bomret/superdev/issues/251)


### Features

* **drift-check:** pin the sections a canonical reference's readers are sent to ([4577285](https://codeberg.org/bomret/superdev/commit/457728590cf0aae426d9d823e84577515670efe8))
* **plan:** append new slices to a feature that already has them ([#250](https://codeberg.org/bomret/superdev/issues/250)) ([2584511](https://codeberg.org/bomret/superdev/commit/25845110672f1949c63cd1fe9071f5e763a91cb0)), closes [#245](https://codeberg.org/bomret/superdev/issues/245) [#248](https://codeberg.org/bomret/superdev/issues/248) [#247](https://codeberg.org/bomret/superdev/issues/247) [#244](https://codeberg.org/bomret/superdev/issues/244) [#246](https://codeberg.org/bomret/superdev/issues/246) [#249](https://codeberg.org/bomret/superdev/issues/249) [#32](https://codeberg.org/bomret/superdev/issues/32)

# [0.29.0](https://codeberg.org/bomret/superdev/compare/v0.28.2...v0.29.0) (2026-08-15)


### Bug Fixes

* **scope:** read a ledger written with CRLF line endings ([#220](https://codeberg.org/bomret/superdev/issues/220)) ([a85e739](https://codeberg.org/bomret/superdev/commit/a85e739a8d23546d286b62b6ee5126a3e18146fe))


### Features

* **chain:** close the plugin audit's tier 1 defects and tier 3 hardening ([#233](https://codeberg.org/bomret/superdev/issues/233)) ([55ddaad](https://codeberg.org/bomret/superdev/commit/55ddaadf4c3a699828dbab9dd416033e6c81ca38)), closes [#230](https://codeberg.org/bomret/superdev/issues/230) [#231](https://codeberg.org/bomret/superdev/issues/231) [#232](https://codeberg.org/bomret/superdev/issues/232)
* **kb:** extend an aggregate knowledge-base page instead of replacing it ([#241](https://codeberg.org/bomret/superdev/issues/241)) ([9b5cf64](https://codeberg.org/bomret/superdev/commit/9b5cf645be2188b680b977ebc8eeb53dfbeb5d31)), closes [#237](https://codeberg.org/bomret/superdev/issues/237) [#235](https://codeberg.org/bomret/superdev/issues/235) [#236](https://codeberg.org/bomret/superdev/issues/236) [#238](https://codeberg.org/bomret/superdev/issues/238) [#239](https://codeberg.org/bomret/superdev/issues/239) [#240](https://codeberg.org/bomret/superdev/issues/240) [#32](https://codeberg.org/bomret/superdev/issues/32)
* **scope:** record a defect the run leaves standing ([#228](https://codeberg.org/bomret/superdev/issues/228)) ([87e6d76](https://codeberg.org/bomret/superdev/commit/87e6d76baf9c43903c1889072f4b17819e746a9a)), closes [#223](https://codeberg.org/bomret/superdev/issues/223) [#224](https://codeberg.org/bomret/superdev/issues/224) [#225](https://codeberg.org/bomret/superdev/issues/225) [#226](https://codeberg.org/bomret/superdev/issues/226) [#227](https://codeberg.org/bomret/superdev/issues/227)
* **verification:** scope the loop's test runs to the changed paths ([#221](https://codeberg.org/bomret/superdev/issues/221)) ([3c846bd](https://codeberg.org/bomret/superdev/commit/3c846bda3eb7a370772da49e6dfc903daa9db142)), closes [#214](https://codeberg.org/bomret/superdev/issues/214) [#215](https://codeberg.org/bomret/superdev/issues/215) [#216](https://codeberg.org/bomret/superdev/issues/216) [#217](https://codeberg.org/bomret/superdev/issues/217) [#215](https://codeberg.org/bomret/superdev/issues/215) [#216](https://codeberg.org/bomret/superdev/issues/216) [#217](https://codeberg.org/bomret/superdev/issues/217) [#218](https://codeberg.org/bomret/superdev/issues/218)

## [0.28.2](https://codeberg.org/bomret/superdev/compare/v0.28.1...v0.28.2) (2026-08-12)


### Bug Fixes

* **scope:** give the hooks one shared ledger header reader ([#212](https://codeberg.org/bomret/superdev/issues/212)) ([b8a4057](https://codeberg.org/bomret/superdev/commit/b8a405790cf6e4bc64c7e465ac66bbdefb636375)), closes [#209](https://codeberg.org/bomret/superdev/issues/209) [#210](https://codeberg.org/bomret/superdev/issues/210)

## [0.28.1](https://codeberg.org/bomret/superdev/compare/v0.28.0...v0.28.1) (2026-08-11)


### Bug Fixes

* **scope-prune:** recognise a squash-merged scope ([#204](https://codeberg.org/bomret/superdev/issues/204)) ([3f1898e](https://codeberg.org/bomret/superdev/commit/3f1898efade9e0e37d5cde6fb016a01778b04681)), closes [#198](https://codeberg.org/bomret/superdev/issues/198) [#199](https://codeberg.org/bomret/superdev/issues/199)

# [0.28.0](https://codeberg.org/bomret/superdev/compare/v0.27.0...v0.28.0) (2026-08-09)


### Features

* **kb:** make the knowledge-base publish its own command ([#196](https://codeberg.org/bomret/superdev/issues/196)) ([f196ec6](https://codeberg.org/bomret/superdev/commit/f196ec603e394ae423d89f2c01c3dd06dea813a1)), closes [#193](https://codeberg.org/bomret/superdev/issues/193) [#194](https://codeberg.org/bomret/superdev/issues/194) [#195](https://codeberg.org/bomret/superdev/issues/195)
* **scope:** run state owned by a deterministic CLI (scope.js) ([#191](https://codeberg.org/bomret/superdev/issues/191)) ([8cc5756](https://codeberg.org/bomret/superdev/commit/8cc575637f1c3cad0e772a4a17fb0959db9834de)), closes [#187](https://codeberg.org/bomret/superdev/issues/187) [#188](https://codeberg.org/bomret/superdev/issues/188) [#189](https://codeberg.org/bomret/superdev/issues/189) [#190](https://codeberg.org/bomret/superdev/issues/190) [#187](https://codeberg.org/bomret/superdev/issues/187)

# [0.27.0](https://codeberg.org/bomret/superdev/compare/v0.26.1...v0.27.0) (2026-08-05)


* feat!: lead the feature label and scope branch with the change type ([#165](https://codeberg.org/bomret/superdev/issues/165)) ([196d7a5](https://codeberg.org/bomret/superdev/commit/196d7a5c09959617bc3eed49dbbb8d9d1713cc3b))


### Bug Fixes

* **scope:** resolve the scope branch from the ledger and validate both label segments ([#171](https://codeberg.org/bomret/superdev/issues/171)) ([73c66cb](https://codeberg.org/bomret/superdev/commit/73c66cb2f00f7a846c6d72137248e2c454a2defe)), closes [#166](https://codeberg.org/bomret/superdev/issues/166) [#167](https://codeberg.org/bomret/superdev/issues/167) [#168](https://codeberg.org/bomret/superdev/issues/168) [#169](https://codeberg.org/bomret/superdev/issues/169)


### Features

* add the Forgejo store seed and harden the plugin's guard and ledger contracts ([#186](https://codeberg.org/bomret/superdev/issues/186)) ([1dc0dc7](https://codeberg.org/bomret/superdev/commit/1dc0dc72564ccbb2c583eaffc1e93b07661bc12d)), closes [#172](https://codeberg.org/bomret/superdev/issues/172) [#173](https://codeberg.org/bomret/superdev/issues/173) [#183](https://codeberg.org/bomret/superdev/issues/183) [#180](https://codeberg.org/bomret/superdev/issues/180) [#174](https://codeberg.org/bomret/superdev/issues/174) [#185](https://codeberg.org/bomret/superdev/issues/185) [#177](https://codeberg.org/bomret/superdev/issues/177) [#176](https://codeberg.org/bomret/superdev/issues/176)
* **review:** derive the reviewer's own criteria and gate a ceiling note ([#170](https://codeberg.org/bomret/superdev/issues/170)) ([586330b](https://codeberg.org/bomret/superdev/commit/586330b29058d4f9ad32c577480834c46c0c4059)), closes [#163](https://codeberg.org/bomret/superdev/issues/163) [#164](https://codeberg.org/bomret/superdev/issues/164)


### BREAKING CHANGES

* scope branches are named `<type>/<slug>` rather than
`superdev/<slug>`, and feature labels carry a change-type prefix on every slice
store. An in-flight run on a `superdev/*` branch keeps working, but scope-prune
no longer recognises its branch as merged, so its run root needs removing by
hand.

Co-Authored-By: Claude Opus 5 <noreply@anthropic.com>

## [0.26.1](https://codeberg.org/bomret/superdev/compare/v0.26.0...v0.26.1) (2026-08-03)


### Bug Fixes

* **drift-check:** close the open review findings from feat/afk and feat/scope-anchor ([#161](https://codeberg.org/bomret/superdev/issues/161)) ([d96de2b](https://codeberg.org/bomret/superdev/commit/d96de2b775738417685c86ebabb82f219cfbd7c4)), closes [#128](https://codeberg.org/bomret/superdev/issues/128) [#139](https://codeberg.org/bomret/superdev/issues/139) [#143](https://codeberg.org/bomret/superdev/issues/143) [#144](https://codeberg.org/bomret/superdev/issues/144) [#134](https://codeberg.org/bomret/superdev/issues/134) [#136](https://codeberg.org/bomret/superdev/issues/136) [#145](https://codeberg.org/bomret/superdev/issues/145)

# [0.26.0](https://codeberg.org/bomret/superdev/compare/v0.25.1...v0.26.0) (2026-08-02)


### Bug Fixes

* **afk:** make an unattended sweep safe to run ([#151](https://codeberg.org/bomret/superdev/issues/151)) ([ae29413](https://codeberg.org/bomret/superdev/commit/ae29413f629065ddb2dd35aa75440ad16db7c972)), closes [#146](https://codeberg.org/bomret/superdev/issues/146) [#133](https://codeberg.org/bomret/superdev/issues/133) [#132](https://codeberg.org/bomret/superdev/issues/132)
* **chain:** commit design docs only from the base branch ([#156](https://codeberg.org/bomret/superdev/issues/156)) ([75983b1](https://codeberg.org/bomret/superdev/commit/75983b1f35a2206367ae75c331d4148ffae231d6)), closes [#135](https://codeberg.org/bomret/superdev/issues/135) [#135](https://codeberg.org/bomret/superdev/issues/135)


### Features

* **chain:** record a pass the run did not get ([#155](https://codeberg.org/bomret/superdev/issues/155)) ([f827474](https://codeberg.org/bomret/superdev/commit/f827474a6f12a6731f5c142be264dfb5560743a3)), closes [#152](https://codeberg.org/bomret/superdev/issues/152) [#153](https://codeberg.org/bomret/superdev/issues/153) [#154](https://codeberg.org/bomret/superdev/issues/154)

## [0.25.1](https://codeberg.org/bomret/superdev/compare/v0.25.0...v0.25.1) (2026-08-02)


### Bug Fixes

* **afk:** select scope anchors so single-slice plans are visible ([#148](https://codeberg.org/bomret/superdev/issues/148)) ([e9ba979](https://codeberg.org/bomret/superdev/commit/e9ba97917bb6832b63d9515ecc41a9f7d9c94bc3)), closes [#140](https://codeberg.org/bomret/superdev/issues/140) [#141](https://codeberg.org/bomret/superdev/issues/141) [#146](https://codeberg.org/bomret/superdev/issues/146) [#143](https://codeberg.org/bomret/superdev/issues/143) [#144](https://codeberg.org/bomret/superdev/issues/144) [#143](https://codeberg.org/bomret/superdev/issues/143) [#144](https://codeberg.org/bomret/superdev/issues/144) [#143](https://codeberg.org/bomret/superdev/issues/143) [#144](https://codeberg.org/bomret/superdev/issues/144)

# [0.25.0](https://codeberg.org/bomret/superdev/compare/v0.24.0...v0.25.0) (2026-08-02)


### Features

* **afk:** sweep the planned backlog unattended ([#137](https://codeberg.org/bomret/superdev/issues/137)) ([d2db43b](https://codeberg.org/bomret/superdev/commit/d2db43bc37c292af461abc3ddb5fb5038a68804e)), closes [#131](https://codeberg.org/bomret/superdev/issues/131) [#130](https://codeberg.org/bomret/superdev/issues/130) [#129](https://codeberg.org/bomret/superdev/issues/129) [#136](https://codeberg.org/bomret/superdev/issues/136) [#135](https://codeberg.org/bomret/superdev/issues/135) [#134](https://codeberg.org/bomret/superdev/issues/134) [#133](https://codeberg.org/bomret/superdev/issues/133) [#136](https://codeberg.org/bomret/superdev/issues/136)

# [0.24.0](https://codeberg.org/bomret/superdev/compare/v0.23.0...v0.24.0) (2026-07-31)


### Bug Fixes

* **chain:** re-run the doc pass after a fix cycle, harden the prune gate ([#126](https://codeberg.org/bomret/superdev/issues/126)) ([cfa09d4](https://codeberg.org/bomret/superdev/commit/cfa09d4cffc2fe55cf792568243479b304e00972)), closes [#124](https://codeberg.org/bomret/superdev/issues/124) [#125](https://codeberg.org/bomret/superdev/issues/125)


### Features

* **docs:** configurable, language-neutral writing standard for the doc agents ([#110](https://codeberg.org/bomret/superdev/issues/110)) ([6cb27bc](https://codeberg.org/bomret/superdev/commit/6cb27bcdb146c47981b8725cab0a9f49016ff9b9)), closes [#107](https://codeberg.org/bomret/superdev/issues/107) [#108](https://codeberg.org/bomret/superdev/issues/108)
* **evals:** validate grader shape and score operation coverage ([#115](https://codeberg.org/bomret/superdev/issues/115)) ([1982490](https://codeberg.org/bomret/superdev/commit/1982490eb59e824c12dafc023c61600c9f36be1f))
* **implement:** disentangle the implement tail into a four-command chain ([#122](https://codeberg.org/bomret/superdev/issues/122)) ([7aec5f3](https://codeberg.org/bomret/superdev/commit/7aec5f3c9b4d1b4b58c5294201667f3048340e95)), closes [#113](https://codeberg.org/bomret/superdev/issues/113) [#112](https://codeberg.org/bomret/superdev/issues/112) [#114](https://codeberg.org/bomret/superdev/issues/114)
* **plan:** assign every issue a run creates to the store's configured account ([#98](https://codeberg.org/bomret/superdev/issues/98)) ([0bc5aaf](https://codeberg.org/bomret/superdev/commit/0bc5aafe9ad6cdab24ac2fbe3848f5f3e9422788)), closes [#97](https://codeberg.org/bomret/superdev/issues/97)
* **references:** extend controlled prose with five Handbook rules ([#127](https://codeberg.org/bomret/superdev/issues/127)) ([718898c](https://codeberg.org/bomret/superdev/commit/718898cfba0ca794907c714bec2415d9cb60b97e))
* **setup:** add GitHub Issues as a first-class slice store ([#102](https://codeberg.org/bomret/superdev/issues/102)) ([ceaae00](https://codeberg.org/bomret/superdev/commit/ceaae0091e213e32fec902e153b8adc84137539f))

# [0.23.0](https://codeberg.org/bomret/superdev/compare/v0.22.0...v0.23.0) (2026-07-30)


### Features

* **plan:** draw the slice graph and touch map when a plan earns them ([#94](https://codeberg.org/bomret/superdev/issues/94)) ([37362ab](https://codeberg.org/bomret/superdev/commit/37362abb6460331411f0ace9f9c0be3776b5b20c)), closes [#91](https://codeberg.org/bomret/superdev/issues/91) [#92](https://codeberg.org/bomret/superdev/issues/92) [#93](https://codeberg.org/bomret/superdev/issues/93)

# [0.22.0](https://codeberg.org/bomret/superdev/compare/v0.21.0...v0.22.0) (2026-07-24)


### Bug Fixes

* **implement:** address run-root artifacts by absolute path ([#85](https://codeberg.org/bomret/superdev/issues/85)) ([f7d700a](https://codeberg.org/bomret/superdev/commit/f7d700a5f8b523693af5c94520d8e1b9250c72ae)), closes [#84](https://codeberg.org/bomret/superdev/issues/84)


### Features

* enumerate domain-level edge cases at plan time and share the test smells ([#90](https://codeberg.org/bomret/superdev/issues/90)) ([8feb817](https://codeberg.org/bomret/superdev/commit/8feb817377fb249d2dd49d05fc65aa65fb65a5b5)), closes [#87](https://codeberg.org/bomret/superdev/issues/87) [#88](https://codeberg.org/bomret/superdev/issues/88)

# [0.21.0](https://codeberg.org/bomret/superdev/compare/v0.20.0...v0.21.0) (2026-07-22)


### Features

* tick DoD boxes on confirm and delete seeded brainstorm intents ([#83](https://codeberg.org/bomret/superdev/issues/83)) ([e51cd61](https://codeberg.org/bomret/superdev/commit/e51cd6194d8b78bb4ab4ee80b4dd2b2aca66c42d))

# [0.20.0](https://codeberg.org/bomret/superdev/compare/v0.19.0...v0.20.0) (2026-07-21)


### Bug Fixes

* **plan:** make AskUserQuestion the default surface for optioned questions ([04e66e4](https://codeberg.org/bomret/superdev/commit/04e66e43ff3870ece61bf84d3c7d01e855e537b4))


### Features

* **document:** add brownfield bootstrap mode for /superdev:document ([#80](https://codeberg.org/bomret/superdev/issues/80)) ([1a7ff65](https://codeberg.org/bomret/superdev/commit/1a7ff65460c093b7d3c4f42a4184b83b15120dfd)), closes [#79](https://codeberg.org/bomret/superdev/issues/79)
* fix review findings and harden the doc loop against drift ([#78](https://codeberg.org/bomret/superdev/issues/78)) ([1ea87c2](https://codeberg.org/bomret/superdev/commit/1ea87c2cd5ea85b280480c7b3cda9579186f0232)), closes [#70](https://codeberg.org/bomret/superdev/issues/70) [#77](https://codeberg.org/bomret/superdev/issues/77) [#75](https://codeberg.org/bomret/superdev/issues/75) [#74](https://codeberg.org/bomret/superdev/issues/74) [#71](https://codeberg.org/bomret/superdev/issues/71) [#73](https://codeberg.org/bomret/superdev/issues/73) [#72](https://codeberg.org/bomret/superdev/issues/72) [#76](https://codeberg.org/bomret/superdev/issues/76)
* **plan:** seed interview from existing brainstorm intent ([18b3e95](https://codeberg.org/bomret/superdev/commit/18b3e95b526b0df622154d4d21a34f03b2bfcbc9))
* **setup:** discover and record repo toolchain in docs/agents/toolchain.md ([#82](https://codeberg.org/bomret/superdev/issues/82)) ([a8509c7](https://codeberg.org/bomret/superdev/commit/a8509c760fbf37ed76aac1f983d0a0e0a02f50e2)), closes [#81](https://codeberg.org/bomret/superdev/issues/81)

# [0.19.0](https://codeberg.org/bomret/superdev/compare/v0.18.0...v0.19.0) (2026-07-21)


### Features

* **review:** reframe final-reviewer around five adversarial axes ([#68](https://codeberg.org/bomret/superdev/issues/68)) ([f9dadca](https://codeberg.org/bomret/superdev/commit/f9dadca2b72ea6793c46d366d4df89203eea5132))

# [0.18.0](https://codeberg.org/bomret/superdev/compare/v0.17.0...v0.18.0) (2026-07-15)


### Features

* reader-test reconciled docs with fresh-context doc-reader ([d2c990c](https://codeberg.org/bomret/superdev/commit/d2c990cd4d96e6e1b8ccf34811518845e1cf38b2))

# [0.17.0](https://codeberg.org/bomret/superdev/compare/v0.16.0...v0.17.0) (2026-07-14)


### Features

* harden guard hooks, slim always-on prompt cost, add adversarial review lenses ([79ee41a](https://codeberg.org/bomret/superdev/commit/79ee41ac89e7681bd5df1be6a3216b649acc0dbe))

# [0.16.0](https://codeberg.org/bomret/superdev/compare/v0.15.0...v0.16.0) (2026-07-12)


### Features

* **hooks:** nest .superdev run roots under scopes/, auto-prune completed ones ([3b8fbf4](https://codeberg.org/bomret/superdev/commit/3b8fbf4215373f7883e08fbb7ab9c49a4fb2cedb))

# [0.15.0](https://codeberg.org/bomret/superdev/compare/v0.14.4...v0.15.0) (2026-07-10)


### Features

* **references:** add doc-verification discipline ([874bb9c](https://codeberg.org/bomret/superdev/commit/874bb9cc81429eb9668473d909933087436949cc))

## [0.14.4](https://codeberg.org/bomret/superdev/compare/v0.14.3...v0.14.4) (2026-07-10)


### Bug Fixes

* **brainstorm:** rename skateboard to Minimal Lovable Product (MLP) ([04b2b4a](https://codeberg.org/bomret/superdev/commit/04b2b4a4a096a530bc1f974ba44f694a45865edb))

## [0.14.3](https://codeberg.org/bomret/superdev/compare/v0.14.2...v0.14.3) (2026-07-09)


### Bug Fixes

* **context:** rename PRD to feature specification across knowledge-base docs ([fe0124e](https://codeberg.org/bomret/superdev/commit/fe0124ea3910e94ceb3bb3cc57bf521081073a5b))

## [0.14.2](https://codeberg.org/bomret/superdev/compare/v0.14.1...v0.14.2) (2026-07-09)


### Bug Fixes

* **plan:** pin per-slice test interface, flag tautological tests, standardize on specification ([63f097b](https://codeberg.org/bomret/superdev/commit/63f097bca4911529b70be00f7e4f84c5d58b7ffa))

## [0.14.1](https://codeberg.org/bomret/superdev/compare/v0.14.0...v0.14.1) (2026-07-09)


### Bug Fixes

* **context:** correct contradictory glossary/spec claims, rename grilling to cross-examination ([4d7f738](https://codeberg.org/bomret/superdev/commit/4d7f738c0c5cc021a422c1139f3f1cc2d4a4fbc2))

# [0.14.0](https://codeberg.org/bomret/superdev/compare/v0.13.0...v0.14.0) (2026-07-08)


### Bug Fixes

* **plan:** push base-branch design-doc commits before the scope PR ([769163e](https://codeberg.org/bomret/superdev/commit/769163ed48833e456b996596f22944d833156533))


### Features

* **review:** add rule-compliance lens + review report sharpening ([#65](https://codeberg.org/bomret/superdev/issues/65)) ([b6f6ea6](https://codeberg.org/bomret/superdev/commit/b6f6ea60e61e29b4c4f0a542c6cda2747bdd5b04)), closes [#63](https://codeberg.org/bomret/superdev/issues/63) [#64](https://codeberg.org/bomret/superdev/issues/64)

# [0.13.0](https://codeberg.org/bomret/superdev/compare/v0.12.0...v0.13.0) (2026-07-06)


### Bug Fixes

* **agents:** pin implementer/reviewer/doc-writer to Sonnet 4.6 ([eb93dd9](https://codeberg.org/bomret/superdev/commit/eb93dd9298ad5e2950ed66bf0af904384c284b74))


### Features

* **plan:** tie recommended-answer rule to AskUserQuestion ([#59](https://codeberg.org/bomret/superdev/issues/59)) ([ac5869e](https://codeberg.org/bomret/superdev/commit/ac5869edf9678698b1723b5b6f19e2cbf5f83208)), closes [#58](https://codeberg.org/bomret/superdev/issues/58)
* **review:** fold code-review-skill checklists into reviewer agents ([#57](https://codeberg.org/bomret/superdev/issues/57)) ([d187817](https://codeberg.org/bomret/superdev/commit/d18781799ee501ee55d6273e7e64ec11c7acfc82)), closes [#54](https://codeberg.org/bomret/superdev/issues/54) [#55](https://codeberg.org/bomret/superdev/issues/55) [#56](https://codeberg.org/bomret/superdev/issues/56)

# [0.12.0](https://codeberg.org/bomret/superdev/compare/v0.11.0...v0.12.0) (2026-07-04)


### Bug Fixes

* **hooks,agents:** close guard bypasses + implement injection mitigation from review ([#53](https://codeberg.org/bomret/superdev/issues/53)) ([6125b9b](https://codeberg.org/bomret/superdev/commit/6125b9b5427d8252b4860f09568f18c361570678)), closes [#32](https://codeberg.org/bomret/superdev/issues/32)
* **implement:** de-interleave into tier playbooks + serial doc reconcile ([#49](https://codeberg.org/bomret/superdev/issues/49)) ([d227c0c](https://codeberg.org/bomret/superdev/commit/d227c0ca9fe4b5df6e2640d6ca9fc44072e1daaf)), closes [#48](https://codeberg.org/bomret/superdev/issues/48)


### Features

* **authoring:** deepen /plan + /brainstorm to skill-depth via shared references ([#52](https://codeberg.org/bomret/superdev/issues/52)) ([c24568d](https://codeberg.org/bomret/superdev/commit/c24568da15a1ff6ce50adbc794501e1bf8a79d1d))
* **plan:** harden authoring + review prompts ([#51](https://codeberg.org/bomret/superdev/issues/51)) ([6b7be0b](https://codeberg.org/bomret/superdev/commit/6b7be0b85735cb577c4fbc3a2f61acb757900cfc))

# [0.11.0](https://codeberg.org/bomret/superdev/compare/v0.10.1...v0.11.0) (2026-07-04)


### Features

* **implement, hooks:** parallel-safe lite runs — scope worktree + run-lock ([#42](https://codeberg.org/bomret/superdev/issues/42)) ([d17ea85](https://codeberg.org/bomret/superdev/commit/d17ea85d32d5a2b1fb920cf7db0f5e087771bfc0)), closes [#39](https://codeberg.org/bomret/superdev/issues/39) [#40](https://codeberg.org/bomret/superdev/issues/40)

## [0.10.1](https://codeberg.org/bomret/superdev/compare/v0.10.0...v0.10.1) (2026-07-04)


### Bug Fixes

* **implement:** key run root on bare slug to avoid .superdev/superdev nesting ([#38](https://codeberg.org/bomret/superdev/issues/38)) ([2d3820d](https://codeberg.org/bomret/superdev/commit/2d3820d13a4b8fe009066f9c29333be4abdcc378))

# [0.10.0](https://codeberg.org/bomret/superdev/compare/v0.9.0...v0.10.0) (2026-07-04)


### Features

* lite execution tier for /superdev:implement ([#30](https://codeberg.org/bomret/superdev/issues/30)) ([b3cce1e](https://codeberg.org/bomret/superdev/commit/b3cce1e92d45f0531cba2164fefc936777c6323d)), closes [#29](https://codeberg.org/bomret/superdev/issues/29)

# [0.9.0](https://codeberg.org/bomret/superdev/compare/v0.8.0...v0.9.0) (2026-07-04)


### Features

* /superdev:brainstorm — discovery front-end for vague ideas ([#20](https://codeberg.org/bomret/superdev/issues/20)) ([5281c06](https://codeberg.org/bomret/superdev/commit/5281c06a87dfad713466df5917815388902e9127)), closes [#18](https://codeberg.org/bomret/superdev/issues/18)
* cap the per-slice fix loop at 3 strikes ([041c511](https://codeberg.org/bomret/superdev/commit/041c511e063a5e76b2676f544c4a51c5a0157698))
* optional epic for single-slice plans (+ Haiku for status/upgrade) ([#24](https://codeberg.org/bomret/superdev/issues/24)) ([8aaa281](https://codeberg.org/bomret/superdev/commit/8aaa2819494da6e15db58779e92fcb956ddc0920)), closes [21/#22](https://codeberg.org/bomret/superdev/issues/22)
* revise recorded decisions when the interview overturns them ([#26](https://codeberg.org/bomret/superdev/issues/26)) ([05b8574](https://codeberg.org/bomret/superdev/commit/05b8574b79ad86ad12aab5fdb7757ca65c977aa4))


### Performance Improvements

* run status and upgrade commands on Haiku ([#23](https://codeberg.org/bomret/superdev/issues/23)) ([53fc00a](https://codeberg.org/bomret/superdev/commit/53fc00af8c09118934270a17045103e761ca1d74))

# [0.8.0](https://codeberg.org/bomret/superdev/compare/v0.7.0...v0.8.0) (2026-07-03)


### Features

* secret hygiene in subagent bodies ([#17](https://codeberg.org/bomret/superdev/issues/17)) ([caa5c00](https://codeberg.org/bomret/superdev/commit/caa5c00189a0a1867bdf1ba107dba9a49cca4638)), closes [#15](https://codeberg.org/bomret/superdev/issues/15)

# [0.7.0](https://codeberg.org/bomret/superdev/compare/v0.6.0...v0.7.0) (2026-07-03)


### Features

* token discipline in subagent bodies ([#14](https://codeberg.org/bomret/superdev/issues/14)) ([b532d88](https://codeberg.org/bomret/superdev/commit/b532d88448fcd89fd0f11eb1d86d155cba59f065)), closes [#12](https://codeberg.org/bomret/superdev/issues/12)

# [0.6.0](https://codeberg.org/bomret/superdev/compare/v0.5.0...v0.6.0) (2026-07-03)


### Features

* /superdev:review — standalone review command ([#11](https://codeberg.org/bomret/superdev/issues/11)) ([3f2d2a1](https://codeberg.org/bomret/superdev/commit/3f2d2a1427391fe7eee06f6cc4fa3af1b6f34958)), closes [#9](https://codeberg.org/bomret/superdev/issues/9)

# [0.5.0](https://codeberg.org/bomret/superdev/compare/v0.4.2...v0.5.0) (2026-07-03)


### Features

* self-improvements scope — /superdev:status, eval harness, parallelism cap, resume section, worked example ([a40719e](https://codeberg.org/bomret/superdev/commit/a40719ee00da066320a6fd1e019dc8801ae2a23f)), closes [#8](https://codeberg.org/bomret/superdev/issues/8)

## [0.4.2](https://codeberg.org/bomret/superdev/compare/v0.4.1...v0.4.2) (2026-07-03)


### Bug Fixes

* **hooks:** merge-guard no longer false-positives on git merge-base ([9b64d49](https://codeberg.org/bomret/superdev/commit/9b64d492c7df7c762f46ee738b27400cb1ff6594))

## [0.4.1](https://codeberg.org/bomret/superdev/compare/v0.4.0...v0.4.1) (2026-07-03)


### Bug Fixes

* **hooks:** worktree-sweep only sweeps merged AND worked slice branches ([844c96b](https://codeberg.org/bomret/superdev/commit/844c96b62d07f9a1ce7f231616489f00178a1e38))

# [0.4.0](https://codeberg.org/bomret/superdev/compare/v0.3.1...v0.4.0) (2026-07-03)


### Bug Fixes

* **implement:** namespace run artifacts + slice branches per scope ([8e1e66c](https://codeberg.org/bomret/superdev/commit/8e1e66ce408636d59c244bb9afb0242995fed4c5))


### Features

* add /superdev:upgrade self-upgrade command ([6080500](https://codeberg.org/bomret/superdev/commit/608050005328d6e5164514222c18e96420c15ebc))
* **hooks:** worktree-sweep Stop hook — deterministic worktree cleanup ([caf8c12](https://codeberg.org/bomret/superdev/commit/caf8c1213c5b21d3583416bb72261df60870f129))
* **implement:** final worktree sweep after the PR ([0e66014](https://codeberg.org/bomret/superdev/commit/0e6601449bf68e628478acb96ee0c50adf9d1ec6))
* **implement:** per-slice progress log the controller guarantees ([8e674fe](https://codeberg.org/bomret/superdev/commit/8e674fe0d0c006b5b5c8b0a845692b0cd1a818a4))

## [0.3.1](https://codeberg.org/bomret/superdev/compare/v0.3.0...v0.3.1) (2026-07-02)


### Bug Fixes

* drop manifest hooks field (Claude Code auto-loads hooks/hooks.json) ([000af2b](https://codeberg.org/bomret/superdev/commit/000af2bf29094f4c218886698f8df1ef0b2babad))

# [0.3.0](https://codeberg.org/bomret/superdev/compare/v0.2.0...v0.3.0) (2026-07-02)


### Features

* **hooks:** SessionStart update-check + document updating ([bbdf9b3](https://codeberg.org/bomret/superdev/commit/bbdf9b3ca24018a98439897a0aa248cca2e47466))
* walk issues along the tracker's status workflow ([145b41d](https://codeberg.org/bomret/superdev/commit/145b41da107671fa6c3a3eeec6946a97d82bcbd6))
