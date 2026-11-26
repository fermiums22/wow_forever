local _, ns = ...
-- Keep about five seconds of observations. Healing starts a new segment.
function ns.lifetime(samples, now, hp)
    local last = samples[#samples]
    if last and (hp > last.hp or now - last.t > 2) then
        for i = #samples, 1, -1 do samples[i] = nil end
    end
    samples[#samples + 1] = {t = now, hp = hp}
    while #samples > 1 and now - samples[1].t > 5 do table.remove(samples, 1) end
    local first = samples[1]
    local dt, loss = now - first.t, first.hp - hp
    if dt >= 1.2 and loss > 0 then return hp * dt / loss end
end

function ns.choose(s)
    local spells = s.spells
    local function can(k)
        local a = spells[k]
        return a and a.ready and a.cost <= s.mana and (not s.moving or a.instant)
    end
    local function wand(reason)
        if s.wand then return "wand", reason end
        return "wait", "Сохрани здоровье · дай демону атаковать"
    end
    local function lasts(seconds)
        return not s.ttd or s.ttd > seconds
    end
    local burning = s.immolate > 0
    local function finishes(k)
        local a = spells[k]
        return can(k) and s.absoluteHP and a.hit and a.hit >= s.targetHP
    end
    if s.wand and s.absoluteHP and s.wandHit and s.targetHP <= s.wandHit then
        return wand("Хватит примерно одного выстрела")
    end
    if burning and finishes("Conflagrate") then return "Conflagrate", "Мгновенное добивание" end
    if finishes("Shadowburn") then return "Shadowburn", "Мгновенное добивание" end
    if s.ttd and s.ttd <= 1.6 then return wand("Цель почти мертва · сбереги ману") end
    local pressured = s.health / s.maxHealth < (s.attacked and 0.70 or 0.50)
    if pressured and can("DrainLife") and lasts(2) then
        return "DrainLife", "Восстанови здоровье под уроном"
    end
    local filler = spells.Incinerate and "Incinerate" or "ShadowBolt"
    local bolt = spells[filler]
    local reserve = math.floor(0.12 * s.maxMana)
    local economy = s.mana < 0.35 * s.maxMana
    if economy then
        if s.health > 0.8 * s.maxHealth and s.tapSafe and not s.attacked and
           can("LifeTap") and lasts(5) then return "LifeTap", "Есть запас здоровья на обмен" end
        if burning and finishes(filler) and lasts(bolt.cast) then return filler, "Одного каста должно хватить" end
        if can("DrainLife") and s.health < s.maxHealth * 0.75 and lasts(2) then
            return "DrainLife", "Верни здоровье, пока демон бьёт"
        end
        if can("Corruption") and not s.corrupted and s.ttd and s.ttd >= 12 and
           s.mana >= spells.Corruption.cost + reserve then
            return "Corruption", "Цель проживёт несколько тиков"
        end
        if s.wand or not can(filler) then return wand("Мало маны · сохрани её для следующего пула") end
    end
    if burning and can("Conflagrate") then
        return "Conflagrate", "На цели есть твой Жертвенный огонь"
    end
    if not burning and can("Immolate") and bolt and lasts(spells.Immolate.cast + bolt.cast + 1) and
       not finishes(filler) and s.mana >= spells.Immolate.cost + bolt.cost + reserve then
        local conflag = spells.Conflagrate
        if conflag and conflag.cooldownReady and s.mana >= spells.Immolate.cost + conflag.cost + bolt.cost + reserve then
            return "Immolate", conflag.name .. " → " .. bolt.name
        end
        return "Immolate", "Затем " .. bolt.name .. " · маны хватает на связку"
    end
    if can(filler) and lasts(bolt.cast + 0.2) then
        return filler, burning and filler == "Incinerate" and "Цель горит · бонус к урону" or "Прямой урон по цели"
    end
    if can("Shadowburn") and (s.moving or not lasts(2.5)) then return "Shadowburn", "Урон без остановки на каст" end
    if s.moving then return "wait", "В движении · дождись остановки" end
    if can("LifeTap") and s.tapSafe and not s.attacked and s.health > s.maxHealth * 0.8 and lasts(5) then
        return "LifeTap", "Восстанови ману"
    end
    return wand("Долгий каст сейчас невыгоден")
end
