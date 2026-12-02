local p = {}
function p.main(frame)
    local parent = frame:getParent()
    local args = parent and parent.args or frame.args
    local model = {}
    for _, key in ipairs({'seed', 'dim', 'layer', 'poi', 'coords', 'x', 'z', 'zoom', 'filter', 'worldgen'}) do
        model[key] = mw.text.trim(args[key] or '')
    end
    return mw.ext.mustache.render('ChunkbaseNH', model)
end
return p
