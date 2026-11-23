local frame = CreateFrame("Frame")
local active, session, started, wall, ownsLog
local function safe(value)
    if issecretvalue and issecretvalue(value) then return "?" end
    if value == nil then return "-" end
    return tostring(value):gsub('[|"\\%c]', ' ')
end

local function row(kind, a, b)
    if not active then return end
    local ms = math.floor((GetTime() - started) * 1000 + 0.5)
    local rows = BGRecorderDB.rows
    rows[#rows+1] = table.concat({"BGR1", session, wall, ms, kind, safe(a), (safe(b))}, "|")
end

local function unitRow(unit)
    if not active then return end
    row("UNIT_" .. unit, UnitName(unit), UnitGUID(unit))
end

local hooked = {}
local function hookBars()
    local prefixes = {"ActionButton","MultiBarBottomLeftButton","MultiBarBottomRightButton",
        "MultiBarRightButton","MultiBarLeftButton","MultiBar5Button","MultiBar6Button",
        "MultiBar7Button","PetActionButton"}
    for _, prefix in ipairs(prefixes) do
        for i = 1,12 do
            local name = prefix .. i
            local button = _G[name]
            if button and not hooked[name] then
                local ok = pcall(button.HookScript, button, "PostClick", function(_, mouse, down)
                    if active then
                        local detail = safe(mouse) .. "/" .. safe(down)
                        if prefix ~= "PetActionButton" and GetActionInfo then
                            local okInfo, kind, id = pcall(GetActionInfo, button.action)
                            if okInfo then detail = detail .. " " .. safe(kind) .. " " .. safe(id) end
                        end
                        row("BUTTON", name, detail)
                    end
                end)
                hooked[name] = ok
            end
        end
    end
end

local function enableDiskLog()
    local ok, before = pcall(LoggingCombat)
    ownsLog = false
    local enabled = before == true and ok
    if ok and before == false then
        local changed, result = pcall(LoggingCombat, true)
        ownsLog = changed and result == true
        enabled = ownsLog
    end
    row("DISK_LOG", enabled and "on" or "unknown")
    return enabled
end

local function start()
    if active then print("Session Recorder: запись уже идёт.") return end
    BGRecorderDB = BGRecorderDB or {rows={}}
    wall = time()
    started = GetTime()
    session = wall .. "-" .. (#BGRecorderDB.rows+1)
    active = true
    row("START", GetZoneText(), GetLocale())
    unitRow("player")
    unitRow("pet")
    unitRow("target")
    unitRow("focus")
    if not enableDiskLog() then
        local current = session
        C_Timer.After(11, function()
            if active and session == current and not enableDiskLog() then
                print("Session Recorder: проверь запись журнала боя командой /combatlog.")
            end
        end)
    end
    print("Session Recorder: начата новая запись.")

end

local function stop()
    if not active then return end
    row("STOP")
    active = false
    if ownsLog then
        local ok, state = pcall(LoggingCombat, false)
        if not ok or state ~= false then print("Session Recorder: проверь, выключился ли журнал боя.") end
    end
    ownsLog = false
end

local events = {"PLAYER_LOGIN","PLAYER_LOGOUT","PLAYER_TARGET_CHANGED","PLAYER_FOCUS_CHANGED",
    "PLAYER_REGEN_DISABLED","PLAYER_REGEN_ENABLED","PLAYER_DEAD","PLAYER_ALIVE","UNIT_PET",
    "ZONE_CHANGED_NEW_AREA","UI_ERROR_MESSAGE","UNIT_SPELLCAST_SENT","UNIT_SPELLCAST_START",
    "UNIT_SPELLCAST_SUCCEEDED","UNIT_SPELLCAST_FAILED","UNIT_SPELLCAST_INTERRUPTED",
    "UNIT_SPELLCAST_CHANNEL_START","UNIT_SPELLCAST_CHANNEL_STOP"}
for _, event in ipairs(events) do pcall(frame.RegisterEvent, frame, event) end
frame:SetScript("OnEvent", function(_, event, unit, arg2, arg3, arg4)
    if event == "PLAYER_LOGIN" then
        hookBars()
        if not active then start() end
        return
    end
    if not active then return end
    if event == "PLAYER_LOGOUT" then stop()
    elseif event == "PLAYER_TARGET_CHANGED" then unitRow("target")
    elseif event == "PLAYER_FOCUS_CHANGED" then unitRow("focus")
    elseif event == "UNIT_PET" then if safe(unit) == "player" then unitRow("pet") end
    elseif event:find("^UNIT_SPELLCAST") then
        local actor = safe(unit)
        if actor == "player" or actor == "pet" then
            local id = arg3
            if event == "UNIT_SPELLCAST_SENT" then id = arg4 end
            row(event, actor, id)
        end
    elseif event == "ZONE_CHANGED_NEW_AREA" then row(event, GetZoneText())
    else row(event, unit, arg2) end
end)

SLASH_BGRECORDER1 = "/bgr"
SLASH_BGRECORDER2 = "/sessionlog"
SlashCmdList.BGRECORDER = function(input)
    local cmd, label = input:match("^%s*(%S+)%s*(.-)%s*$")
    if cmd == "start" then start()
    elseif cmd == "stop" then stop() print("Session Recorder: для сохранения введи /reload или выйди из игры обычным способом.")
    elseif cmd == "press" then row("PRESS", label)
    elseif cmd == "mark" then row("MARK", label)
    else print("Session Recorder: " .. (active and "идёт запись" or "выключен") .. " — /bgr start, stop, mark, press") end
end

