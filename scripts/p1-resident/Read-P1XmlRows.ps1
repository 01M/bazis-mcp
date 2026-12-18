# P1-only stdin adapter. Traversal, dimensions, and hole rules from
# Read-MoventoSpecification.ps1 at 9c7d1fe; stock is unchanged.
$ErrorActionPreference='Stop'
[Console]::OutputEncoding=[Text.UTF8Encoding]::new($false)
function Require([bool]$ok,[string]$message){ if(!$ok){throw $message} }
function Plain([System.Xml.XmlNode]$n){
 Require ($n.NamespaceURI -eq '' -and $n.Attributes.Count -eq 0) "Unsupported decoration: $($n.LocalName)"
}
function Text([System.Xml.XmlNode]$node,[string]$tag){
 $found=@($node.SelectNodes($tag))
 Require ($found.Count -le 1) "Repeated XML field: $tag"
 if(!$found.Count){return $null}
 Plain $found[0]
 Require (@($found[0].SelectNodes('*')).Count -eq 0) "Unsupported nested field: $tag"
 return $found[0].InnerText.Trim()
}
function Number([System.Xml.XmlNode]$node,[string]$tag){
    $s=Text $node $tag
    if([string]::IsNullOrWhiteSpace($s)){return $null}
    $n=0.0
    Require ([double]::TryParse($s.Replace(',','.'),[Globalization.NumberStyles]::Float,[Globalization.CultureInfo]::InvariantCulture,[ref]$n) -and [double]::IsFinite($n)) "Invalid XML numeric field: $tag"
    return $n
}
$settings=[System.Xml.XmlReaderSettings]::new()
$settings.DtdProcessing=[System.Xml.DtdProcessing]::Prohibit
$settings.XmlResolver=$null
$settings.MaxCharactersInDocument=32MB
$reader=[System.Xml.XmlReader]::Create([Console]::OpenStandardInput(),$settings)
$doc=[System.Xml.XmlDocument]::new()
$doc.XmlResolver=$null
try{$doc.Load($reader)}finally{$reader.Dispose()}
Require ($doc.DocumentElement.LocalName -ceq 'Проект') 'Not a BAZIS native specification project.'
Require (@($doc.DocumentElement.SelectNodes('Изделие')).Count -eq 1 -and @($doc.SelectNodes('//Изделие')).Count -eq 1) 'Export exactly one product.'
$product=$doc.DocumentElement.SelectSingleNode('Изделие')
Require ((Number $product 'Количество') -eq 1) 'Export exactly one product instance with explicit quantity 1.'
Require (@($doc.SelectNodes("//*[namespace-uri()!='']")).Count -eq 0) 'Namespaced XML is unsupported.'
function Read-PanelRows([System.Xml.XmlNode]$parent,[int]$depth){
    Require ($depth -le 32) 'Native panel hierarchy too deep.'
    Require (@($parent.SelectNodes('СписокЭлементов')).Count -le 1) 'Repeated native item list.'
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
function Children([System.Xml.XmlNode]$n){
 @($n.SelectNodes('*'))
}
function ListAt([System.Xml.XmlNode]$node,[string]$name,[string]$item){
 $lists=@($node.SelectNodes($name));Require ($lists.Count -le 1) "Duplicate XML list: $name"
 foreach($l in $lists){
  Plain $l
  foreach($child in (Children $l)){
   Require ($child.Name -ceq $item) "Unsupported list child: $($child.Name)"
   Plain $child
   $child
  }
  Require (@($l.SelectNodes("text()[normalize-space(.)!='']")).Count -eq 0) "Unexpected list text: $name"
 }
}
$rows=@(foreach($row in $entries){
 $node=$row.Node;Plain $node
 Require (@($node.SelectNodes('ОсновнойМатериал')).Count -eq 1) 'Expected one core material'
 Plain ($node.SelectSingleNode('ОсновнойМатериал'))
 Require (@($node.SelectNodes(".//*[starts-with(name(),'ОблицовкаПласти')]")).Count -eq @($node.SelectNodes('ОблицовкаПласти1|ОблицовкаПласти2')).Count) 'Unknown or nested XML face group.'
 $groups=@(foreach($i in 1,2){
  $tag='ОблицовкаПласти'+$i
  if(!$node.SelectSingleNode($tag)){continue}
  $layers=@(foreach($layer in (ListAt $node $tag 'Пласть')){
   Require (@($layer.SelectNodes("text()[normalize-space(.)!='']")).Count -eq 0) 'Unexpected face layer text.'
   $fields=@(foreach($field in (Children $layer)){
    Plain $field
    Require (@($field.SelectNodes('*')).Count -eq 0) 'Unexpected nested face field.'
    [pscustomobject]@{tag=$field.Name;text=$field.InnerText}
   })
   [pscustomobject]@{tag=$layer.Name;fields=$fields}
  })
  [pscustomobject]@{tag=$tag;layers=$layers}
 })
 $nativeHoles=@(foreach($hole in (ListAt $node 'Отверстия' 'Отверстие')){
        $allowed=@('Тип','Диаметр','Глубина','ПозицияX','ПозицияY','ПозицияZ','НаправлениеX','НаправлениеY','НаправлениеZ')
        Require (@($hole.SelectNodes('*') | Where-Object {$_.Name -cnotin $allowed}).Count -eq 0) 'Unknown bore field.'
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
 $edges=@(foreach($i in 1,2,3,4){ListAt $node ('СписокКромок'+$i) 'Кромка'})
 foreach($list in $node.SelectNodes(".//*[starts-with(name(),'СписокКромок')]")){
  if(![object]::ReferenceEquals($list.ParentNode,$node) -or $list.Name -cnotin @('СписокКромок1','СписокКромок2','СписокКромок3','СписокКромок4')){
   Require ($list.Attributes.Count -eq 0 -and $null -eq $list.SelectSingleNode('*') -and [string]::IsNullOrWhiteSpace($list.InnerText)) 'Unsupported nonempty native edge list.'
  }
 }
 [pscustomobject]@{Name=(Text $node 'Наименование');Designation=(Text $node 'Обозначение');
  Position=(Text $node 'Позиция');Quantity=$row.Quantity;Material=(Text $node 'ОсновнойМатериал/Наименование');
  MaterialCode=(Text $node 'ОсновнойМатериал/Код');CoreThicknessMm=(Number $node 'ОсновнойМатериал/Толщина');
  TotalThicknessMm=(Number $node 'ОбщаяТолщина');FinishedLengthMm=(Number $node 'Длина_готовой_детали');
  FinishedWidthMm=(Number $node 'Ширина_готовой_детали');EdgeCountPerPanel=$edges.Count;
  VeneerCountPerPanel=(@($groups | ForEach-Object {$_.layers}).Count);FaceGroups=$groups;nativeHoles=$nativeHoles}
})
[Console]::Write((ConvertTo-Json -InputObject $rows -Depth 20 -Compress))
