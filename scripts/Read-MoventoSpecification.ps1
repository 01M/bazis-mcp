[CmdletBinding()]
param(
    [Parameter(Mandatory)][string]$SpecificationPath,
    [string]$RunDirectory,
    [string]$SectionWorkerId,
    [string]$SectionJobId
)
$ErrorActionPreference='Stop'
$lab=Join-Path $env:LOCALAPPDATA 'BazisMcpLab'
function Read-Json([string]$p){ Get-Content -LiteralPath $p -Raw | ConvertFrom-Json }
function Require([bool]$ok,[string]$message){ if(!$ok){throw $message} }
function Text([System.Xml.XmlNode]$node,[string]$tag){
    $child=$node.SelectSingleNode($tag)
    if($null -eq $child){return $null}
    return $child.InnerText.Trim()
}
function Number([System.Xml.XmlNode]$node,[string]$tag){
    $s=Text $node $tag
    if([string]::IsNullOrWhiteSpace($s)){return $null}
    $n=0.0
    Require ([double]::TryParse($s.Replace(',','.'),[Globalization.NumberStyles]::Float,[Globalization.CultureInfo]::InvariantCulture,[ref]$n) -and [double]::IsFinite($n)) "Invalid XML numeric field: $tag"
    return $n
}
function Near($a,$b){ return ($null -ne $a -and $null -ne $b -and [Math]::Abs([double]$a-[double]$b) -le 0.101) }
function Pair($a,$b,$x,$y){ return ((Near $a $x) -and (Near $b $y)) -or ((Near $a $y) -and (Near $b $x)) }
function BoreMatch($a,$b){
    if($a.Count -ne $b.Count){return $false}
    $left=[Collections.Generic.List[object]]::new()
    foreach($h in $b){$left.Add($h)}
    foreach($h in $a){
        $found=-1
        for($i=0;$i -lt $left.Count;$i++){
            $expected=$left[$i]
            # Native XML omits depth for through holes. Never invent a depth
            # or interpret a missing blind-hole depth as a through hole.
            $sameDepth=if($h.drillMode -eq 1){$null -eq $h.depthMm}else{Near $h.depthMm $expected.depthMm}
            $geometry=($null -ne $expected.localEntry -and $null -ne $expected.localDirection -and
                $expected.localEntry.Count -eq 3 -and $expected.localDirection.Count -eq 3)
            if($geometry){
                for($axis=0;$axis -lt 3;$axis++){
                    if(!(Near $h.localEntry[$axis] $expected.localEntry[$axis]) -or
                        [Math]::Abs([double]$h.localDirection[$axis]-[double]$expected.localDirection[$axis]) -gt 0.001){$geometry=$false;break}
                }
            }
            if($geometry -and $h.drillMode -eq $expected.drillMode -and (Near $h.diameterMm $expected.diameterMm) -and $sameDepth){$found=$i;break}
        }
        if($found -lt 0){return $false}
        $left.RemoveAt($found)
    }
    return $true
}
$section=$PSBoundParameters.ContainsKey('SectionWorkerId') -or $PSBoundParameters.ContainsKey('SectionJobId')
if($section){
    Require (!$PSBoundParameters.ContainsKey('RunDirectory') -and $SectionWorkerId -match '^movento-worker-[a-f0-9]{32}$' -and
        $SectionJobId -match '^[a-z0-9][a-z0-9_-]{0,47}$') 'Supply exact SectionWorkerId and SectionJobId, not RunDirectory.'
    $raw=& node (Join-Path $PSScriptRoot 'Read-SectionSpecificationEvidence.mjs') $SectionWorkerId $SectionJobId
    Require ($LASTEXITCODE -eq 0) 'Joined section artifact evidence failed.'
    $projection=$raw | ConvertFrom-Json
    Require ($projection.schemaVersion -eq 1 -and $projection.kind -ceq 'joined-section') 'Wrong production projection.'
    $dir=$projection.directory;$model=$projection.model
    $reopen=[pscustomobject]@{file=$projection.file;inspection=$projection.inspection}
    $session=[pscustomobject]@{CarcassWidthMm=$projection.carcassWidthMm}
    Require ((Split-Path $dir -Parent) -ieq $lab -and (Split-Path $dir -Leaf) -match '^project-[a-f0-9]{32}$' -and
        $model -ieq (Join-Path $dir 'export\result.b3d') -and (Get-FileHash -LiteralPath $model).Hash -ieq $reopen.file.sha256) 'Joined section model evidence mismatch.'
}else{
    if(!$RunDirectory){
        $RunDirectory=Get-ChildItem -LiteralPath $lab -Directory -Filter 'movento-*' |
            Where-Object {$_.Name -match '^movento-[a-f0-9]{32}$'} |
            Sort-Object CreationTime -Descending |
            Where-Object {
                $p=Join-Path $_.FullName 'reopen-result.json'
                (Test-Path -LiteralPath $p -PathType Leaf) -and (Read-Json $p).inspection.fixtureFree -eq $true
            } | Select-Object -First 1 -ExpandProperty FullName
    }
    Require (![string]::IsNullOrWhiteSpace($RunDirectory)) 'No clean product evidence.'
    $dir=(Resolve-Path -LiteralPath $RunDirectory).Path
    Require ((Split-Path $dir -Parent) -ieq $lab -and (Split-Path $dir -Leaf) -match '^movento-[a-f0-9]{32}$') 'Wrong product directory.'
    $session=Read-Json (Join-Path $dir 'session.json')
    $build=Read-Json (Join-Path $dir 'build-result.json')
    $reopen=Read-Json (Join-Path $dir 'reopen-result.json')
    $model=Join-Path $dir 'export\result.b3d'
    Require ($session.OutputPath -ieq $model -and $build.status -eq 'saved-draft' -and $reopen.status -eq 'reopened-draft' -and
        $build.inspection.fixtureFree -eq $true -and $reopen.inspection.fixtureFree -eq $true -and
        $reopen.inspection.joineryHolesMatched -eq $true -and $reopen.inspection.runnerHolesMatched -eq $true -and
        $build.file.sha256 -ceq $reopen.file.sha256 -and (Get-FileHash -LiteralPath $model).Hash -ieq $reopen.file.sha256) 'Clean model evidence mismatch.'
}
$xmlPath=(Resolve-Path -LiteralPath $SpecificationPath).Path
Require ((Get-Item -LiteralPath $xmlPath).Length -le 32MB) 'XML exceeds size limit.'
$xmlHash=(Get-FileHash -LiteralPath $xmlPath).Hash.ToLowerInvariant()
$settings=[System.Xml.XmlReaderSettings]::new()
$settings.DtdProcessing=[System.Xml.DtdProcessing]::Prohibit
$settings.XmlResolver=$null
$settings.MaxCharactersInDocument=32MB
$reader=[System.Xml.XmlReader]::Create($xmlPath,$settings)
$doc=[System.Xml.XmlDocument]::new()
$doc.XmlResolver=$null
try{$doc.Load($reader)}finally{$reader.Dispose()}
Require ($doc.DocumentElement.LocalName -ceq 'Проект') 'Not a BAZIS native specification project.'
Require (@($doc.DocumentElement.SelectNodes('Изделие')).Count -eq 1 -and @($doc.SelectNodes('//Изделие')).Count -eq 1) 'Export exactly one product.'
$product=$doc.DocumentElement.SelectSingleNode('Изделие')
Require ((Number $product 'Количество') -eq 1) 'Export exactly one product instance with explicit quantity 1.'
$native=$reopen.inspection
$expected=@($native.panels)
$pending=[Collections.Generic.List[object]]::new()
foreach($p in $expected){$pending.Add($p)}
$holes=@($native.joineryHoles)+@($native.runnerHoles)
$rows=[Collections.Generic.List[object]]::new()
$sectionRows=[Collections.Generic.List[object]]::new()
$sectionMappingVerified=$false;$renumbered=0;$groupedRows=0
$issues=[Collections.Generic.List[string]]::new()
$quantity=0;$holeCount=0;$blankCount=0;$matched=0;$matchedBores=0;$throughCount=0;$edgeCount=0;$veneerCount=0;$unresolvedMaterialCount=0;$matchedFinishCounts=0
# Traverse exactly the same item hierarchy as Read-NativeItems below. Reject
# panel rows elsewhere instead of silently ignoring or importing them.
function Read-PanelRows([System.Xml.XmlNode]$parent,[int]$depth){
    Require ($depth -le 32) 'Native panel hierarchy too deep.'
    foreach($item in $parent.SelectNodes('СписокЭлементов/*')){
        if((Text $item 'ТипОбъекта') -ceq 'Панель'){
            Require ($item.LocalName -ceq 'Объект') 'Unsupported native panel item.'
            [pscustomobject]@{Node=$item}
        }
        Read-PanelRows $item ($depth+1)
    }
}
$nodes=@(Read-PanelRows $product 0)
Require ($nodes.Count -gt 0 -and $nodes.Count -le 100) 'No supported panel rows in XML.'
Require ($nodes.Count -eq @($doc.SelectNodes("//*[ТипОбъекта='Панель']")).Count) 'Panel outside the single native product item hierarchy.'
$index=0
$entries=@(foreach($row in $nodes){
    $node=$row.Node
    $n=Number $node 'Количество'
    Require ($null -ne $n -and $n -ge 1 -and $n -eq [Math]::Floor($n)) 'Missing or invalid panel quantity.'
    # Native quantities are relative to actual ancestor items, not the
    # whole project. Apply the same expansion to both supported routes.
    $parent=$node.ParentNode
    while($null -ne $parent -and ![object]::ReferenceEquals($parent,$product)){
        if($parent.ParentNode.LocalName -ceq 'СписокЭлементов'){
            $mult=Number $parent 'Количество'
            Require ($null -ne $mult -and $mult -ge 1 -and $mult -eq [Math]::Floor($mult) -and $mult -le 100) 'Unsupported ancestor panel quantity.'
            $n=$n*$mult
        }
        $parent=$parent.ParentNode
    }
    Require ([object]::ReferenceEquals($parent,$product)) 'Panel outside product.'
    Require ($null -ne $n -and $n -ge 1 -and $n -le 100 -and $n -eq [Math]::Floor($n)) 'Unsupported panel quantity.'
    [pscustomobject]@{Node=$node;Quantity=[int]$n;Designation=(Text $node 'Обозначение');Order=$index}
    $index++
})
# Reserve exact individual identities first, then allocate grouped rows
# from the remaining compatible parts, irrespective of XML row order.
foreach($entry in ($entries | Sort-Object -Property @{Expression={if($_.Quantity -eq 1){0}else{1}}},@{Expression={if($_.Designation -match '^DRAFT\.WALL\.'){0}else{1}}},Order)){
    $node=$entry.Node
    $n=$entry.Quantity
    $quantity+=[int]$n
    Require ($quantity -le 100) 'Too many exported panels.'
    $name=Text $node 'Наименование';$designation=Text $node 'Обозначение'
    $material=Text $node 'ОсновнойМатериал/Наименование'
    $materialCode=Text $node 'ОсновнойМатериал/Код'
    $materialId=Number $node 'ОсновнойМатериал/ID'
    if($null -eq $materialId -or $materialId -lt 0){$unresolvedMaterialCount+=[int]$n}
    $core=Number $node 'ОсновнойМатериал/Толщина'
    $finishL=Number $node 'Длина_готовой_детали';$finishW=Number $node 'Ширина_готовой_детали'
    $blankL=Number $node 'Длина_детали_без_облицовки';$blankW=Number $node 'Ширина_детали_без_облицовки'
    $totalThickness=Number $node 'ОбщаяТолщина'
    $nativeHoles=@(foreach($hole in $node.SelectNodes('Отверстия/Отверстие')){
        $kind=Text $hole 'Тип'
        $mode=switch -CaseSensitive ($kind){'Сквозное'{1};'Глухое'{2};default{throw "Unknown XML hole type: $kind"}}
        $diameter=Number $hole 'Диаметр';$depth=Number $hole 'Глубина'
        Require ($diameter -gt 0 -and (($mode -eq 1 -and $null -eq $depth) -or ($mode -eq 2 -and $depth -gt 0))) 'Invalid native hole diameter/depth.'
        $entry=@(foreach($axis in 'X','Y','Z'){Number $hole ('Позиция'+$axis)})
        $direction=@(foreach($axis in 'X','Y','Z'){Number $hole ('Направление'+$axis)})
        Require ($entry.Count -eq 3 -and $direction.Count -eq 3 -and $null -notin $entry -and $null -notin $direction) 'Missing XML hole coordinates or direction.'
        $norm=[Math]::Sqrt($direction[0]*$direction[0]+$direction[1]*$direction[1]+$direction[2]*$direction[2])
        Require ([Math]::Abs($norm-1) -le 0.001) 'Invalid XML hole direction.'
        [pscustomobject]@{diameterMm=$diameter;depthMm=$depth;drillMode=$mode;localEntry=$entry;localDirection=$direction}
    })
    $holeCount+=$nativeHoles.Count*[int]$n
    $throughCount+=@($nativeHoles | Where-Object {$_.drillMode -eq 1}).Count*[int]$n
    $edges=@($node.SelectNodes('СписокКромок1/Кромка | СписокКромок2/Кромка | СписокКромок3/Кромка | СписокКромок4/Кромка'))
    # Curved/drawing edge lists (e.g. СписокКромокСМЧертеж) have not
    # been calibrated. Do not equate an omitted list to zero edge treatment.
    foreach($list in $node.SelectNodes(".//*[starts-with(local-name(),'СписокКромок')]")){
        if((![object]::ReferenceEquals($list.ParentNode,$node) -or $list.Name -cnotin @('СписокКромок1','СписокКромок2','СписокКромок3','СписокКромок4')) -and
            ($null -ne $list.SelectSingleNode('*') -or ![string]::IsNullOrWhiteSpace($list.InnerText) -or $list.Attributes.Count -gt 0)){
            $issues.Add("Unsupported nonempty native edge list: $($list.Name) / $name")
        }
    }
    $veneers=@($node.SelectNodes('ОблицовкаПласти1/Пласть | ОблицовкаПласти2/Пласть'))
    $edgeCount+=$edges.Count*[int]$n;$veneerCount+=$veneers.Count*[int]$n
    if($blankL -gt 0 -and $blankW -gt 0){$blankCount+=[int]$n}
    $position=Text $node 'Позиция'
    $ids=@()
    if(!$section){
    for($k=0;$k -lt $n;$k++){
        $candidates=@(for($i=0;$i -lt $pending.Count;$i++){
            $p=$pending[$i];$parts=$p.material -split "\r",2
            if($name -cne $p.name){continue}
            if($material -cne $parts[0] -or ($parts.Count -gt 1 -and $materialCode -cne $parts[1]) -or !(Near $core $p.thickness) -or
                !(Pair $finishL $finishW $p.size[0] $p.size[1]) -or !(Near $totalThickness $p.size[2])){continue}
            if($designation -match '^DRAFT\.WALL\.' -and $designation -cne ('DRAFT.WALL.'+$p.id)){continue}
            $pHoles=@($holes | Where-Object {$_.panelId -ceq $p.id})
            $finish=($null -ne $p.bands -and $null -ne $p.veneers -and $p.bands -eq $edges.Count -and $p.veneers -eq $veneers.Count)
            [pscustomobject]@{index=$i;id=$p.id;bores=(BoreMatch $nativeHoles $pHoles);finish=$finish;exactName=($p.name -ceq $name)}
        })
        if(!$candidates.Count){$issues.Add("Unmatched exported panel: $name / $designation");continue}
        $selected=$candidates | Sort-Object -Property @{Expression='bores';Descending=$true},@{Expression='finish';Descending=$true},@{Expression='exactName';Descending=$true},index | Select-Object -First 1
        $ids+=$selected.id;$matched++
        $matchedPanel=$pending[$selected.index]
        if($null -ne $matchedPanel.bands -and $null -ne $matchedPanel.veneers -and $matchedPanel.bands -eq $edges.Count -and $matchedPanel.veneers -eq $veneers.Count){$matchedFinishCounts++}else{$issues.Add("Edge/veneer count differs or is unavailable for panel: $name")}
        if($selected.bores){$matchedBores++}else{$issues.Add("Local hole position/direction/diameter/depth inventory differs or missing for panel: $name")}
        $pending.RemoveAt($selected.index)
    }
    }
    $row=[pscustomobject]@{
        Name=$name;Designation=$designation;Position=$position;Quantity=[int]$n
        Material=$material;MaterialCode=$materialCode;MaterialId=$materialId;CoreThicknessMm=$core;TotalThicknessMm=$totalThickness
        FinishedLengthMm=$finishL;FinishedWidthMm=$finishW;UncoatedLengthMm=$blankL;UncoatedWidthMm=$blankW
        HolesPerPanel=$nativeHoles.Count;ThroughHolesPerPanel=@($nativeHoles | Where-Object {$_.drillMode -eq 1}).Count;EdgeCountPerPanel=$edges.Count;VeneerCountPerPanel=$veneers.Count;MatchedPanelIds=$ids
        ModelArticlePositions=@()
    }
    $rows.Add($row)
    if($section){
        $entryData=[ordered]@{}
        foreach($property in $row.PSObject.Properties){$entryData[$property.Name]=$property.Value}
        $entryData['nativeHoles']=$nativeHoles
        $sectionRows.Add([pscustomobject]$entryData)
    }
}
if($section){
    # Allocate the entire export jointly. The matcher consumes only the verified
    # local projection and parsed XML facts; no arbitrary first-candidate match.
    $payload=@{panels=$expected;holes=$holes;rows=$sectionRows.ToArray()} | ConvertTo-Json -Depth 100 -Compress
    $raw=$payload | & node (Join-Path $PSScriptRoot 'Compare-SectionXmlRows.mjs')
    Require ($LASTEXITCODE -eq 0) 'Section XML allocation failed.'
    $mapping=$raw | ConvertFrom-Json
    if(!$mapping.ok){foreach($issue in $mapping.issues){$issues.Add([string]$issue)}}
    else{
        Require (@($mapping.rows).Count -eq $rows.Count) 'Wrong section mapping row count.'
        for($i=0;$i -lt $rows.Count;$i++){
            $row=$rows[$i];$m=$mapping.rows[$i]
            Require (@($m.ids).Count -eq $row.Quantity -and @($m.modelArticlePositions).Count -eq $row.Quantity) 'Wrong mapped quantity.'
            $row.MatchedPanelIds=@($m.ids);$row.ModelArticlePositions=@($m.modelArticlePositions)
            if($row.Quantity -gt 1){$groupedRows++}
            foreach($id in $m.ids){
                $found=@($pending | Where-Object {$_.id -ceq $id})
                Require ($found.Count -eq 1) 'Missing or reused mapped model panel.'
                if($found[0].articlePosition -cne $row.Position){$renumbered++}
                $matched++;$matchedBores++;$matchedFinishCounts++;[void]$pending.Remove($found[0])
            }
        }
        Require ($pending.Count -eq 0) 'Unconsumed mapped model panels.'
        $sectionMappingVerified=$true
    }
}
Require ((Get-FileHash -LiteralPath $xmlPath).Hash -ieq $xmlHash -and (Get-FileHash -LiteralPath $model).Hash -ieq $reopen.file.sha256) 'Input changed during inspection.'
$summary=[ordered]@{
    Status=if($matched -eq $expected.Count -and $quantity -eq $expected.Count -and $matchedBores -eq $expected.Count -and $blankCount -eq $expected.Count -and $matchedFinishCounts -eq $expected.Count -and $issues.Count -eq 0){'NativeSpecificationCompared'}else{'NativeSpecificationNeedsReview'}
    FixtureFree=$true;CarcassWidthMm=$session.CarcassWidthMm;EvidenceKind=if($section){'joined-section'}else{'movento'}
    NativeNumberingExportVerified=$false;NativePanelPositionsMatched=($sectionMappingVerified -and $renumbered -eq 0 -and $issues.Count -eq 0);ProductionDocumentsApproved=$false
    NativePanelMappingVerified=($sectionMappingVerified -and $issues.Count -eq 0);ModelGroupingProfilesVerified=($sectionMappingVerified -and $issues.Count -eq 0)
    RenumberedPanelCount=$renumbered;GroupedPanelRows=$groupedRows;XmlContourGeometryVerified=$false;XmlFinishMaterialVerified=$false;XmlFinishPlacementVerified=$false
    ExpectedPanels=$expected.Count;ExportedPanelQuantity=$quantity;MatchedFinishedGeometryAndMaterial=$matched
    PanelsWithMatchingLocalHoleGeometry=$matchedBores;PanelsWithMatchingHoleDiameterDepthInventory=$matchedBores;ExpectedCalculatedHoles=$holes.Count;ExportedHoleCount=$holeCount
    ExportedThroughHoles=$throughCount;ExportedBlindHoles=($holeCount-$throughCount)
    ExportedBands=$edgeCount;ExportedVeneers=$veneerCount;PanelsWithMatchingFinishCounts=$matchedFinishCounts
    PanelsWithUnresolvedMaterialId=$unresolvedMaterialCount;MaterialDatabaseBindingVerified=$false
    LocalHoleGeometryVerified=($matchedBores -eq $expected.Count -and $quantity -eq $expected.Count -and $holeCount -eq $holes.Count -and $expected.Count -gt 0)
    FinishPlacementVerified=$false
    PanelsWithNativeUncoatedDimensions=$blankCount
    ManufacturingBlankSizesVerified=$false;EngineeringApproved=$false
    ModelSha256=$reopen.file.sha256;SpecificationSha256=$xmlHash;Issues=@($issues.ToArray())
}
$reportPath=Join-Path $dir ('native-specification-'+[guid]::NewGuid().ToString('N')+'.json')
# Preserve native hierarchy; never sum parent purchased assemblies and
# their constituent objects into a procurement total.
function Read-NativeItems([System.Xml.XmlNode]$parent,[double]$multiplier,[int]$depth){
    Require ($depth -le 32) 'Native item hierarchy too deep.'
    foreach($item in $parent.SelectNodes('СписокЭлементов/*')){
        $q=Number $item 'Количество'
        Require ($null -ne $q -and $q -gt 0 -and $q*$multiplier -le 1000000) 'Invalid native item quantity.'
        $name=Text $item 'Наименование';$code=Text $item 'Код';$type=Text $item 'ТипОбъекта'
        $children=@(Read-NativeItems $item ($q*$multiplier) ($depth+1))
        [pscustomobject]@{
            Type=$type;Name=$name;Code=$code;Position=(Text $item 'Позиция');Designation=(Text $item 'Обозначение')
            Quantity=$q;ExpandedQuantity=$q*$multiplier;MaterialId=(Number $item 'ОсновнойМатериал/ID')
            HoleOnly=($type -ceq 'Фурнитура' -and $code -ceq '-Отв.')
            Children=$children
        }
    }
}
$items=@(Read-NativeItems $product 1 0)
$report=[ordered]@{Summary=$summary;Panels=$rows.ToArray();NativeItems=$items;ProcurementApproved=$false;UnmatchedModelPanelIds=@($pending | ForEach-Object {$_.id})}
[IO.File]::WriteAllText($reportPath,($report | ConvertTo-Json -Depth 90),[Text.UTF8Encoding]::new($false))
[pscustomobject]($summary+@{ReportPath=$reportPath})
